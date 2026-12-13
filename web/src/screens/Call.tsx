import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { Waveform, Notice, Icon, MicOrb, ContactAvatar } from "../components/Shared";
import { speak, stopSpeaking } from "../lib/speech";
import { startCapture } from "../lib/capture";
import { startDirect, type DirectHandle } from "../lib/realtime";
import { PcmPlayer } from "../lib/audio";
import { makeVoice, playBlob, stopBlob, blobMs, sayHere, chosenVoice, myVoiceFailed } from "../lib/voice";
import { myVoiceId } from "../lib/myVoice";
import { DIRECT_READY } from "../lib/prefs";
import { PAUSE_MS } from "../lib/prefs";
import type { Msg } from "../lib/session";
import { cleanTurn, speakToCaller, needsReadback } from "../lib/pipeline";
import { enhancedSummarize, enhancedTranscribe, enhancedTts } from "../lib/api";
import { isYes, parseChoice, isEndCall } from "../lib/intent";
import { addHistory } from "../lib/storage";
import type { CallLine, ProfilePhrase } from "../lib/types";

type Phase =
  | "connecting"
  | "idle"
  | "listening"
  | "processing"
  | "confirmNumber"
  | "confirmLow"
  | "quickReplies"
  | "speaking"
  | "callerTurn"
  | "review" // hear the line yourself, then send
  | "direct" // Direct voice: always listening, AI repeats you cleanly
  | "raw" // speaker bypassed the filter: their own voice is live
  | "ended";

const QUICK_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6"] as const;

export function Call() {
  const { profile, status, activeContact, setScreen, setProfile, t, cname, prefs, session, setSession, setPrefs } = useStore();
  const [phase, setPhase] = useState<Phase>("connecting");
  const [lines, setLines] = useState<CallLine[]>([]);
  const [interim, setInterim] = useState("");
  const [level, setLevel] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [callerCaption, setCallerCaption] = useState("");
  // On-screen "caller is waiting" nudge, shown in the caller panel.
  const [callerWait, setCallerWait] = useState<string | null>(null);
  const [summary, setSummary] = useState("");

  // Low-confidence correction state.
  const [guess, setGuess] = useState<{ a: string; b: string } | null>(null);
  const failCount = useRef(0);
  // Text awaiting number read-back confirmation.
  const [pending, setPending] = useState("");

  const capture = useRef<ReturnType<typeof startCapture> | null>(null);
  const raf = useRef<number | null>(null);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noiseSince = useRef<number | null>(null);
  const noiseWarned = useRef(false); // spoken-noise-warning fired this turn?
  const micOpen = useRef(false); // is a capture mic currently live?
  const linesRef = useRef<CallLine[]>([]);
  const interimRef = useRef("");

  // Live mode + engines.
  const live = prefs.mode === "live";
  const [engine, setEngine] = useState<"direct" | "text">(
    DIRECT_READY && prefs.engine === "direct" && status.openai && prefs.mode === "live" ? "direct" : "text"
  );
  const [raw, setRaw] = useState(false);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const [paused, setPaused] = useState(false);
  const direct = useRef<DirectHandle | null>(null);
  const player = useRef<PcmPlayer | null>(null);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const rawRef = useRef(false);
  rawRef.current = raw;
  const endedRef = useRef(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const liveRef = useRef(live);
  liveRef.current = live;
  const suspendRef = useRef(false); // the other person is talking: our mic stays quiet
  const heldAudio = useRef<Int16Array[]>([]); // Direct voice: audio held until you tap Send
  const reviewSrc = useRef<"text" | "direct">("text");
  const voiceCache = useRef<{ text: string; blob: Promise<Blob | null> } | null>(null);

  // One rendering per line: preview, replay and send all use the same audio.
  function voiceFor(text: string): Promise<Blob | null> {
    const key = `${chosenVoice(status)}|${text}`;
    if (voiceCache.current?.text !== key) {
      const blob = makeVoice(text, lang, profile!, status).then((b) => {
        if (chosenVoice(status) && myVoiceFailed) setNotice(t("vFellBack"));
        return b;
      });
      voiceCache.current = { text: key, blob };
    }
    return voiceCache.current.blob;
  }

  // Speak a line on the listener's device when connected, else on this one.
  async function announce(text: string): Promise<void> {
    const s = sessionRef.current;
    if (!s?.connected) return sayHere(text, lang, profile!, status, true);
    const blob = await makeVoice(text, lang, profile!, status, true);
    if (blob) {
      s.send({ t: "text", text });
      s.send({ t: "audio", mime: blob.type, data: await blob.arrayBuffer() });
      const ms = await blobMs(blob);
        await new Promise((r) => setTimeout(r, ms + 300));
    } else {
      s.send({ t: "say", text, lang });
      await new Promise((r) => setTimeout(r, Math.min(6000, 800 + text.length * 55)));
    }
  }

  async function previewLine(text: string): Promise<void> {
    const blob = await voiceFor(text);
    if (blob && (await playBlob(blob))) return;
    await speak(text, lang); // browser voice as the last resort
  }

  const lang = profile!.lang;
  const callerName = activeContact?.name || "Caller"; // canonical (saved to history)
  const callerLabel = activeContact ? cname(activeContact) : "Caller"; // shown on screen

  function push(line: CallLine) {
    linesRef.current = [...linesRef.current, line];
    setLines(linesRef.current);
  }

  // ---- Connect: greet the caller in a neutral voice ----
  useEffect(() => {
    const s = sessionRef.current;
    // Deferred one tick: React's dev mode mounts twice, and the cleanup below
    // cancels the first run so the greeting is only sent once.
    const start = setTimeout(() => {
      const intro = t("callerIntro", { name: profile!.name });
      push({ who: "system", text: intro });
      // The intro doubles as a consent notice for the person on the other end.
      announce(intro).then(() => {
        if (endedRef.current) return;
        setPhase("idle");
        kickoff();
      });
    }, 0);
    // Messages from the listener (their replies) and hang-ups.
    s?.setEvents({
      onSendError: () => setNotice(t("notDelivered")),
      onMessage: (m: Msg) => {
        if (m.t === "talking") {
          if (m.on) {
            setCallerCaption("");
            suspendForOther();
          } else resumeAfterOther();
        } else if (m.t === "caption" && m.text.trim()) {
          push({ who: "caller", text: m.text });
          setCallerCaption(m.text);
        }
      },
      onClosed: () => {
        if (!endedRef.current) endCall();
      },
    });
    return () => {
      clearTimeout(start);
      cleanupTurn();
      stopSpeaking();
      stopDirectEngine();
      player.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dev-only test hook: feed a line in as if it had just been spoken and cleaned.
  useEffect(() => {
    if ((import.meta as any).env?.DEV) (window as any).__saafSay = (txt: string) => {
        capture.current?.abort();
        capture.current = null;
        handleCleaned(txt, "", 1);
      };
  });

  // ---- "Caller waiting" nudge: >4s while the user is busy ----
  // While the user is still speaking ("listening") we must NOT play audio: on
  // some devices the speaker bleeds into the mic and pollutes the transcript.
  // So during listening we only show an on-screen caption in the caller panel.
  // We actually speak the nudge (with the NEUTRAL voice, per spec — not the
  // cloned user voice) only during confirm/processing phases, and only when the
  // mic is not open.
  const NUDGE = t("nudge");
  function armCallerWait(mode: "listening" | "confirm") {
    clearCallerWait();
    waitTimer.current = setTimeout(() => {
      setCallerWait(NUDGE);
      if (mode === "confirm" && !micOpen.current) {
        const s = sessionRef.current;
        if (s?.connected) void announce(NUDGE); // the listener hears it
        else speak(NUDGE, lang); // neutral voice, mic is closed — safe to play
      }
    }, 4000);
  }
  function clearCallerWait() {
    if (waitTimer.current) clearTimeout(waitTimer.current);
    waitTimer.current = null;
    setCallerWait(null);
  }

  function cleanupTurn() {
    capture.current?.abort();
    capture.current = null;
    if (raf.current) cancelAnimationFrame(raf.current);
    clearCallerWait();
    noiseSince.current = null;
  }

  // ---- Engines ----
  function kickoff() {
    if (endedRef.current || rawRef.current) return;
    if (engineRef.current === "direct") void startDirectEngine();
    else if (liveRef.current) startUserTurn();
  }

  function directLoop() {
    if (!direct.current) return;
    setLevel(direct.current.level());
    raf.current = requestAnimationFrame(directLoop);
  }

  async function startDirectEngine() {
    if (direct.current) return;
    setNotice(null);
    setInterim("");
    setPaused(false);
    setPhase("direct");
    player.current ||= new PcmPlayer();
    try {
      direct.current = await startDirect(lang, PAUSE_MS[prefs.pause], {
        onAudio: (pcm) => {
          if (prefs.review) {
            // Hold it: you hear it first, and it only goes out when you tap Send.
            heldAudio.current.push(pcm);
            player.current?.play(pcm);
            return;
          }
          const s = sessionRef.current;
          if (s?.connected) {
            s.send({ t: "pcm", data: pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer });
          } else player.current?.play(pcm);
        },
        onFlush: () => {
          heldAudio.current = [];
          player.current?.flush();
          sessionRef.current?.send({ t: "flush" });
        },
        onText: (txt, final) => {
          if (!final) return setInterim(txt);
          setInterim("");
          if (!txt.trim()) return;
          if (prefs.review) {
            direct.current?.mute(true); // don't listen while you review
            startReview(txt, "direct");
          } else {
            push({ who: "you", text: txt, ok: true });
            sessionRef.current?.send({ t: "text", text: txt });
          }
        },
        onError: () => fallbackToText(),
      });
      raf.current = requestAnimationFrame(directLoop);
    } catch {
      fallbackToText();
    }
  }

  function stopDirectEngine() {
    direct.current?.stop();
    direct.current = null;
    player.current?.flush();
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
  }

  // Direct voice failed or timed out → drop to the text pipeline, tell the user.
  function fallbackToText() {
    stopDirectEngine();
    if (endedRef.current) return;
    engineRef.current = "text";
    setEngine("text");
    setNotice(t("directFallback"));
    setPhase("idle");
    if (!rawRef.current) kickoff();
  }

  function switchEngine(e: "direct" | "text") {
    if (e === engine || raw) return;
    capture.current?.abort();
    capture.current = null;
    cleanupTurn();
    stopDirectEngine();
    stopSpeaking();
    engineRef.current = e;
    setEngine(e);
    setNotice(null);
    setPhase("idle");
    kickoff();
  }

  // Instant bypass: the speaker's own voice goes straight through.
  function toggleRaw(on: boolean) {
    setRaw(on);
    rawRef.current = on;
    sessionRef.current?.setRaw(on);
    if (on) {
      capture.current?.abort();
      capture.current = null;
      cleanupTurn();
      stopDirectEngine();
      stopSpeaking();
      setInterim("");
      setPhase("raw");
    } else {
      setPhase("idle");
      kickoff();
    }
  }

  // The other person is talking: stop listening so their voice (coming out of
  // our speaker) is never mistaken for ours.
  function suspendForOther() {
    // Never throw away the speaker's work: a line waiting for Send, a question
    // being answered, or a sentence they are partway through.
    const busy: Phase[] = ["connecting", "speaking", "review", "confirmNumber", "confirmLow", "quickReplies"];
    if (busy.includes(phaseRef.current) || interimRef.current.trim()) return;
    suspendRef.current = true;
    capture.current?.abort();
    capture.current = null;
    cleanupTurn();
    direct.current?.mute(true);
    stopSpeaking();
    setInterim("");
    setPending("");
    setPhase("callerTurn");
  }

  function resumeAfterOther() {
    if (!suspendRef.current) return; // we never paused
    suspendRef.current = false;
    if (endedRef.current || rawRef.current) return;
    if (engineRef.current === "direct" && direct.current) {
      direct.current.mute(false);
      setPhase("direct");
    } else {
      setPhase("idle");
      kickoff();
    }
  }

  // ---- Review: hear the line yourself before the other person does ----
  function submit(text: string) {
    if (prefs.review) startReview(text, "text");
    else deliver(text);
  }

  function startReview(text: string, src: "text" | "direct") {
    reviewSrc.current = src;
    setPending(text);
    setPhase("review");
    armCallerWait("confirm"); // tell the other person we're still here
    if (src === "text") void previewLine(text); // local preview only
  }

  function replayReview() {
    if (reviewSrc.current === "direct") heldAudio.current.forEach((c) => player.current?.play(c));
    else void previewLine(pending);
  }

  function onReview(send: boolean) {
    clearCallerWait();
    stopSpeaking();
    stopBlob();
    const text = pending;
    setPending("");
    if (reviewSrc.current === "direct") {
      const chunks = heldAudio.current;
      heldAudio.current = [];
      if (send) {
        const s = sessionRef.current;
        if (s?.connected) {
          s.send({ t: "text", text });
          chunks.forEach((c) =>
            s.send({ t: "pcm", data: c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) as ArrayBuffer })
          );
        }
        push({ who: "you", text, ok: true });
      } else setNotice(t("okAgain"));
      direct.current?.mute(false);
      setPhase("direct");
      return;
    }
    if (send) deliver(text);
    else {
      setNotice(t("okAgain"));
      setPhase("idle");
      if (liveRef.current) setTimeout(kickoff, 300);
    }
  }

  function togglePause() {
    const next = !paused;
    setPaused(next);
    direct.current?.mute(next);
  }

  // ---- User turn ----
  function animate() {
    const h = capture.current;
    if (h) {
      const lv = h.level();
      setLevel(lv);
      // Background-noise detection: loud, but nothing recognised yet.
      if (lv > 0.5 && !interimRef.current) {
        if (!noiseSince.current) noiseSince.current = Date.now();
        // Use a ref, not the `notice` state (which is stale in this rAF
        // closure), so the warning is spoken at most once per turn.
        else if (Date.now() - noiseSince.current > 1800 && !noiseWarned.current) {
          noiseWarned.current = true;
          setNotice(t("noise"));
          speak(t("noise"), lang);
        }
      } else {
        noiseSince.current = null;
      }
    }
    raf.current = requestAnimationFrame(animate);
  }

  function startUserTurn() {
    setNotice(null);
    setInterim("");
    interimRef.current = "";
    noiseSince.current = null;
    noiseWarned.current = false;
    setGuess(null);
    setPhase("listening");
    micOpen.current = true;
    armCallerWait("listening");
    const h = startCapture(lang, {
      onInterim: (t) => {
        interimRef.current = t;
        setInterim(t);
      },
      record: status.openai,
      silenceMs: PAUSE_MS[prefs.pause],
    });
    capture.current = h;
    raf.current = requestAnimationFrame(animate);
    h.done.then(async (res) => {
      micOpen.current = false;
      // A turn we cancelled on purpose (other person talking, engine switch, bypass): ignore it.
      if (res.error === "aborted") return;
      if (capture.current && capture.current !== h) return;
      if (endedRef.current || rawRef.current || suspendRef.current) return;
      if (raf.current) cancelAnimationFrame(raf.current);
      setLevel(0);
      clearCallerWait();
      capture.current = null;

      // Voice end-call command.
      if (res.text && isEndCall(res.text)) {
        endCall();
        return;
      }
      if (!res.text && !res.audio) {
        setPhase("idle");
        // Live mode: a quiet moment is normal. Keep listening without nagging.
        if (liveRef.current && res.error !== "no-recognition" && res.error !== "not-allowed") {
          setTimeout(kickoff, 300);
          return;
        }
        if (res.error === "no-recognition")
          setNotice(t("noRecogCall"));
        else if (res.error === "not-allowed")
          setNotice(t("micDenied"));
        else setNotice(t("nothingHeard"));
        return;
      }
      setInterim("");
      setPhase("processing");
      const out = await cleanTurn({
        rawTranscript: res.text,
        audio: res.audio,
        profile: profile!,
        status,
        recogniserConfidence: res.confidence,
        faithful: liveRef.current,
      });
      if (out.fellBack) setNotice(t("aiUnavailable"));
      handleCleaned(out.cleaned, out.alternative, out.confidence);
    });
  }

  // ---- Decide what to do with a cleaned sentence ----
  function handleCleaned(cleaned: string, alternative: string, confidence: number) {
    if (!cleaned.trim()) {
      setPhase("idle");
      setNotice(t("nothingHeard"));
      return;
    }
    if (liveRef.current) {
      // Live mode: speak exactly what was said, minus the stammer. No questions.
      submit(cleaned);
      return;
    }
    if (confidence >= 0.75) {
      failCount.current = 0;
      if (needsReadback(cleaned)) {
        setPending(cleaned);
        setPhase("confirmNumber");
        armCallerWait("confirm");
        speak(t("youSaid", { t: cleaned }), lang);
      } else {
        submit(cleaned);
      }
    } else {
      // Low confidence — ask the user to pick.
      setGuess({ a: cleaned, b: alternative || cleaned });
      setPhase("confirmLow");
      armCallerWait("confirm");
      speak(t("didYouSay"), lang);
    }
  }

  // ---- Speak a confirmed sentence to the caller ----
  async function deliver(text: string) {
    clearCallerWait();
    setPhase("speaking");
    push({ who: "you", text, ok: true });
    // Learn the accent: add every confirmed sentence to the profile.
    learnPhrase(text);
    const fellBack = await speakOut(text);
    if (fellBack) setNotice(t("cloneUnavailable"));
    if (endedRef.current) return;
    setPhase("idle");
    if (liveRef.current) setTimeout(kickoff, 250); // hands-free: keep listening
  }

  // Speak to the other person: through their device when a listener is
  // connected, otherwise from this device (single-device demo).
  async function speakOut(text: string): Promise<boolean> {
    const s = sessionRef.current;
    const blob = await voiceFor(text);
    if (s?.connected) {
      s.send({ t: "text", text });
      if (blob) {
        s.send({ t: "audio", mime: blob.type, data: await blob.arrayBuffer() });
        // Let the listener's device finish before we start listening again.
        const ms = await blobMs(blob);
        await new Promise((r) => setTimeout(r, ms + 300));
      } else {
        s.send({ t: "say", text, lang });
        await new Promise((r) => setTimeout(r, Math.min(5000, 400 + text.length * 55)));
      }
      return false;
    }
    if (blob && (await playBlob(blob))) return false;
    const { fellBack } = await speakToCaller(text, profile!, status);
    return fellBack;
  }

  function learnPhrase(text: string) {
    const exists = profile!.phrases.some((p) => p.text.toLowerCase() === text.toLowerCase());
    if (exists) return;
    const next: ProfilePhrase[] = [...profile!.phrases, { text, heard: text }].slice(-60);
    setProfile({ ...profile!, phrases: next });
  }

  // ---- Confirmation handlers ----
  function onConfirmNumber(yes: boolean) {
    clearCallerWait();
    if (yes) {
      const t = pending;
      setPending("");
      deliver(t);
    } else {
      setPending("");
      setPhase("idle");
      setNotice(t("okAgain"));
    }
  }

  function onPickLow(choice: "first" | "second" | "no") {
    clearCallerWait();
    if (!guess) return;
    if (choice === "no") {
      failCount.current += 1;
      setGuess(null);
      if (failCount.current >= 2) {
        setPhase("quickReplies");
        setNotice(t("chooseOrType"));
      } else {
        setPhase("idle");
        setNotice(t("okAgain"));
      }
      return;
    }
    const text = choice === "first" ? guess.a : guess.b;
    failCount.current = 0;
    setGuess(null);
    if (needsReadback(text)) {
      setPending(text);
      setPhase("confirmNumber");
      speak(t("youSaid", { t: text }), lang);
    } else {
      deliver(text);
    }
  }

  // Listen for a short yes/no or choice during a confirm phase.
  function confirmByVoice(kind: "number" | "low" | "review") {
    micOpen.current = true;
    clearCallerWait(); // don't play the nudge into an open mic
    const h = startCapture(lang, { onInterim: () => {}, record: false });
    h.done.then((res) => {
      micOpen.current = false;
      if (kind === "review") {
        if (isYes(res.text)) onReview(true);
        else if (res.text.trim()) onReview(false);
      } else if (kind === "number") onConfirmNumber(isYes(res.text));
      else {
        const c = parseChoice(res.text);
        if (c) onPickLow(c);
      }
    });
  }

  // ---- Caller turn ----
  function startCallerTurn() {
    setCallerCaption("");
    suspendForOther(); // pause our own listening while the caller's side is captured
    micOpen.current = true;
    const h = startCapture(lang, { onInterim: setCallerCaption, record: status.openai });
    h.done.then(async (res) => {
      micOpen.current = false;
      let text = res.text;
      if (status.openai && res.audio && !text) {
        text = (await enhancedTranscribe(res.audio, lang === "en" ? "en" : "hi")) || "";
      }
      if (!text.trim()) {
        setCallerCaption(t("unclear"));
        push({ who: "caller", text: t("unclear") });
        speak(t("askRepeat"), lang); // relay back to caller
      } else {
        setCallerCaption(text);
        push({ who: "caller", text });
      }
      resumeAfterOther();
    });
  }

  // ---- End call + summary ----
  async function endCall() {
    if (endedRef.current) return;
    endedRef.current = true;
    cleanupTurn();
    stopSpeaking();
    stopDirectEngine();
    const sess = sessionRef.current;
    if (sess) {
      sess.send({ t: "end" });
      setTimeout(() => sess.close(), 300);
      setSession(null);
    }
    setPhase("ended");
    const youLines = linesRef.current.filter((l) => l.who === "you").map((l) => l.text);
    const allLines = linesRef.current
      .filter((l) => l.who !== "system")
      .map((l) => `${l.who === "you" ? profile!.name : callerName}: ${l.text}`);

    let sum = youLines.slice(-2).join(" ") || t("noConversation");
    if (status.llm && allLines.length > 0) {
      const s = await enhancedSummarize(allLines, lang === "en" ? "en" : "hi");
      if (s) sum = s;
    }
    setSummary(sum);
    addHistory({
      id: `${Date.now()}`,
      contactName: callerName,
      at: Date.now(),
      summary: sum,
      turns: youLines.length,
    });
  }

  // ---------- Render ----------
  if (phase === "ended") {
    return (
      <div className="space-y-6 text-center pt-10 stagger">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-good text-white animate-pop">
          <Icon name="check" className="h-10 w-10" stroke={2.8} />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-ink">{t("callEnded")}</h1>
          <p className="sub mt-1">{t("callEndedWith", { c: callerLabel })}</p>
        </div>
        <div className="card p-5 text-left">
          <p className="eyebrow mb-2">{t("summary")}</p>
          <div className="text-lg leading-relaxed">{summary}</div>
        </div>
        <button className="btn-primary w-full text-xl" onClick={() => setScreen("home")}>
          <Icon name="home" className="h-6 w-6" /> {t("goHome")}
        </button>
      </div>
    );
  }

  const youLatest = [...lines].reverse().find((l) => l.who === "you");
  const sysLatest = [...lines].reverse().find((l) => l.who === "system");

  // Human-readable live status for the call header.
  const statusMap: Record<Phase, { text: string; tone: string }> = {
    connecting: { text: t("connecting"), tone: "bg-warn live-dot" },
    idle: { text: t("connected"), tone: "bg-good" },
    listening: { text: t("listeningState"), tone: "bg-accent live-dot" },
    processing: { text: t("cleaning"), tone: "bg-brand live-dot" },
    confirmNumber: { text: t("confirmState"), tone: "bg-warn" },
    confirmLow: { text: t("confirmState"), tone: "bg-warn" },
    quickReplies: { text: t("chooseState"), tone: "bg-warn" },
    speaking: { text: t("tellingCaller"), tone: "bg-brand live-dot" },
    callerTurn: { text: t("callerSpeaking"), tone: "bg-brand live-dot" },
    review: { text: t("reviewState"), tone: "bg-warn" },
    direct: { text: t("liveSpeak"), tone: "bg-accent live-dot" },
    raw: { text: t("rawOnLabel"), tone: "bg-warn" },
    ended: { text: t("end"), tone: "bg-muted" },
  };
  const st = statusMap[phase];
  const showDock =
    phase === "listening" || phase === "idle" || phase === "processing" || phase === "connecting" || phase === "direct";
  const inSession = !!session;
  const callerBusy = phase === "listening" || phase === "callerTurn";

  return (
    <div className="flex flex-col gap-4 min-h-[calc(100dvh-1.5rem)]">
      {/* Call bar */}
      <div className="flex items-center gap-3">
        <ContactAvatar id={activeContact?.id || ""} name={callerLabel} size="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <div className="text-2xl font-bold truncate leading-tight">{callerLabel}</div>
          <div className="flex items-center gap-2 text-sm text-muted font-medium">
            <span className={`h-2.5 w-2.5 rounded-full ${st.tone}`} />
            {st.text}
          </div>
        </div>
        <button
          className="btn-danger !min-h-[52px] !px-5 !py-2.5 text-base shrink-0"
          onClick={endCall}
          aria-label="End call"
        >
          <Icon name="phoneOff" className="h-5 w-5" /> {t("end")}
        </button>
      </div>

      {notice && <Notice kind="warn">{notice}</Notice>}

      {phase === "review" && (
        <section ref={(el) => el?.scrollIntoView({ block: "nearest", behavior: "smooth" })} className="rounded-3xl border-2 border-warn/50 bg-warn/10 p-5 space-y-4 animate-fadeInUp" aria-live="polite">
          <div>
            <p className="eyebrow">{t("reviewTitle")}</p>
            <p className="mt-2 text-3xl font-semibold leading-snug">“{pending}”</p>
            <p className="sub mt-2">{t("reviewHint")}</p>
          </div>
          <button className="btn-good w-full text-xl" onClick={() => onReview(true)}>
            <Icon name="check" className="h-6 w-6" stroke={2.8} /> {t("sendIt")}
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-ghost" onClick={replayReview}>
              <Icon name="speaker" className="h-5 w-5" /> {t("replay")}
            </button>
            <button className="btn-ghost" onClick={() => onReview(false)}>
              <Icon name="mic" className="h-5 w-5" /> {t("sayAgain")}
            </button>
          </div>
          <button
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-muted underline underline-offset-2"
            onClick={() => confirmByVoice("review")}
          >
            <Icon name="mic" className="h-4 w-4" /> {t("voiceYesNo")}
          </button>
        </section>
      )}

      {/* Which voice speaks + instant live-mic bypass */}
      <div className="flex items-center gap-2">
        <div className="flex rounded-full border border-line bg-surface p-1" role="radiogroup" aria-label={t("voiceLabel")}>
          {(["ai", "mine"] as const).map((v) => {
            const has = !!status.fish && !!myVoiceId();
            const on = (has ? prefs.voice : "ai") === v;
            return (
              <button
                key={v}
                role="radio"
                aria-checked={on}
                disabled={raw || (v === "mine" && !has)}
                title={v === "mine" && !has ? t("vNotYet") : undefined}
                onClick={() => setPrefs({ voice: v })}
                className={`min-h-[40px] rounded-full px-4 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 disabled:opacity-40 ${
                  on && !raw ? "bg-brand text-white" : "text-muted hover:text-ink"
                }`}
              >
                {t(v === "ai" ? "voiceAi" : "voiceMine")}
              </button>
            );
          })}
        </div>
        <button
          onClick={() => toggleRaw(!raw)}
          aria-pressed={raw}
          className={`ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 px-4 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 ${
            raw ? "border-accent bg-accent text-white" : "border-line bg-surface text-ink hover:border-accent"
          }`}
        >
          <Icon name="mic" className="h-4 w-4" /> {raw ? t("rawBackShort") : t("rawShort")}
        </button>
      </div>

      {/* Caller — large captions so they can be read at a glance */}
      <section className="card p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="chip bg-surface2 text-muted">
            <Icon name="headset" className="h-4 w-4" /> {callerLabel}
          </span>
          {inSession ? (
            <span className="chip bg-good/15 text-goodText">
              <span className="h-2 w-2 rounded-full bg-good live-dot" /> {t("listenerConnectedChip")}
            </span>
          ) : (
            <button
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm font-semibold transition hover:border-brand/60 hover:text-brandText disabled:opacity-40 disabled:pointer-events-none focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
              disabled={phase === "callerTurn"}
              onClick={startCallerTurn}
            >
              <Icon name="headset" className="h-4 w-4" /> {t("callerBtn")}
            </button>
          )}
        </div>
        {phase === "callerTurn" || callerCaption ? (
          <div className="text-2xl leading-snug min-h-[3.5rem] font-medium">
            {callerCaption || <span className="text-muted italic font-normal">{t("hearing")}</span>}
          </div>
        ) : (
          <div className="text-base leading-snug min-h-[3.5rem] text-muted">{sysLatest?.text || "—"}</div>
        )}
        {callerWait && (
          <div className="mt-3 rounded-xl bg-surface2 px-3 py-2 text-sm italic text-muted">“{callerWait}”</div>
        )}
      </section>

      {/* You — what the caller will hear */}
      <section className="rounded-3xl border-2 border-brand/30 bg-brand/5 p-5">
        <span className="chip bg-brand/10 text-brandText mb-2">
          <Icon name="user" className="h-4 w-4" /> {t("clearVoiceLabel", { name: profile!.name })}
        </span>
        <div className="text-2xl font-semibold leading-snug min-h-[3.5rem]">
          {phase === "listening" || phase === "direct" ? (
            interim || (phase === "direct" && youLatest ? youLatest.text : null) || <span className="text-muted font-normal italic">{t("sayIt")}</span>
          ) : youLatest ? (
            <span>
              {youLatest.text}{" "}
              <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-good text-white align-middle">
                <Icon name="check" className="h-4 w-4" stroke={3} />
              </span>
            </span>
          ) : (
            <span className="text-muted font-normal">{t("micHint")}</span>
          )}
        </div>
        {phase === "speaking" && (
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-brandText">
            <Icon name="speaker" className="h-5 w-5" /> {t("telling")}
          </p>
        )}
      </section>

      {/* Number read-back confirmation */}
      {phase === "confirmNumber" && (
        <Notice kind="warn">
          <div className="font-semibold mb-3 text-lg">{t("youSaid", { t: pending })}</div>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-good" onClick={() => onConfirmNumber(true)}>
              <Icon name="check" className="h-5 w-5" stroke={2.8} /> {t("yesSend")}
            </button>
            <button className="btn-ghost" onClick={() => onConfirmNumber(false)}>
              <Icon name="x" className="h-5 w-5" /> {t("noBtn")}
            </button>
          </div>
          <button className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-muted underline underline-offset-2" onClick={() => confirmByVoice("number")}>
            <Icon name="mic" className="h-4 w-4" /> {t("voiceYesNo")}
          </button>
        </Notice>
      )}

      {/* Low-confidence correction */}
      {phase === "confirmLow" && guess && (
        <Notice kind="warn">
          <div className="font-semibold mb-3 text-lg">{t("didYouSay")}</div>
          <div className="grid gap-3">
            <button className="btn-primary text-lg justify-start text-left" onClick={() => onPickLow("first")}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20 text-base">1</span> {guess.a}
            </button>
            <button className="btn-ghost text-lg justify-start text-left" onClick={() => onPickLow("second")}>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface2 text-base">2</span> {guess.b}
            </button>
            <button className="btn-ghost" onClick={() => onPickLow("no")}>
              <Icon name="x" className="h-5 w-5" /> {t("noAgain")}
            </button>
          </div>
          <button className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-muted underline underline-offset-2" onClick={() => confirmByVoice("low")}>
            <Icon name="mic" className="h-4 w-4" /> {t("voicePick")}
          </button>
        </Notice>
      )}

      {/* Quick replies after 2 failed tries */}
      {phase === "quickReplies" && (
        <Notice kind="info">
          <div className="font-semibold mb-3 text-lg">{t("chooseOne")}</div>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_KEYS.map((k) => t(k)).map((q) => (
              <button key={q} className="btn-ghost text-base !py-3 leading-tight" onClick={() => deliver(q)}>
                {q}
              </button>
            ))}
          </div>
          <TypeReply onSend={(x) => deliver(x)} ph={t("typeHere")} label={t("send")} />
        </Notice>
      )}

      {/* Transcript log */}
      <details className="card px-4 py-3 text-base">
        <summary className="cursor-pointer select-none text-sm font-semibold text-muted flex items-center gap-2">
          <Icon name="chat" className="h-5 w-5" /> {t("fullTranscript")}
        </summary>
        <div className="mt-3 space-y-2">
          {lines.length === 0 && <div className="sub">{t("noTalkYet")}</div>}
          {lines.map((l, i) => {
            const who = l.who === "you" ? profile!.name : l.who === "caller" ? callerLabel : "Saaf Awaaz";
            const mine = l.who === "you";
            return (
              <div key={i} className={`flex animate-fadeInUp ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-base ${
                    mine
                      ? "bg-brand text-white rounded-br-md"
                      : l.who === "caller"
                      ? "bg-surface2 rounded-bl-md"
                      : "bg-surface2 text-muted text-sm"
                  }`}
                >
                  <div className={`text-xs font-semibold mb-0.5 ${mine ? "text-white/80" : "text-muted"}`}>{who}</div>
                  <div>{l.text}</div>
                </div>
              </div>
            );
          })}
        </div>
      </details>

      {phase === "raw" && (
        <Notice kind="warn">
          <div className="font-semibold text-lg">{t("rawOnLabel")}</div>
          <button className="btn-primary mt-3 w-full" onClick={() => toggleRaw(false)}>
            {t("rawBack")}
          </button>
        </Notice>
      )}

      <div className="flex-1" />

      {/* Mic dock */}
      {showDock && (
        <div className="sticky bottom-0 -mx-4 border-t border-line/70 bg-paper/95 px-4 pt-3 safe-bottom backdrop-blur">
          <div className="flex flex-col items-center gap-2">
            <Waveform level={level} active={phase === "listening" || (phase === "direct" && !paused)} tone="accent" />
            <MicOrb
              live={phase === "listening" || (phase === "direct" && !paused)}
              busy={phase === "processing"}
              disabled={phase === "connecting"}
              onClick={
                phase === "direct" ? togglePause : phase === "listening" ? () => capture.current?.stop() : startUserTurn
              }
              label={
                phase === "direct"
                  ? paused ? t("pausedTap") : t("pauseTap")
                  : phase === "listening" ? t("sendNow") : t("tapToSpeak")
              }
              size="h-24 w-24"
            />
            <p className="text-base font-semibold text-ink">
              {phase === "direct"
                ? paused ? t("pausedTap") : t("liveSpeak")
                : phase === "listening"
                ? t("sendNow")
                : phase === "processing"
                ? t("cleaning")
                : t("tapToSpeak")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function TypeReply({ onSend, ph, label }: { onSend: (t: string) => void; ph: string; label: string }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex gap-2 mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) {
          onSend(v.trim());
          setV("");
        }
      }}
    >
      <input
        className="input flex-1"
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder={ph}
      />
      <button className="btn-primary" type="submit">
        {label}
      </button>
    </form>
  );
}
