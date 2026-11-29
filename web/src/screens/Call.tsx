import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { Waveform, Notice } from "../components/Shared";
import { speak, stopSpeaking } from "../lib/speech";
import { startCapture } from "../lib/capture";
import { cleanTurn, speakToCaller, needsReadback } from "../lib/pipeline";
import { enhancedSummarize, enhancedTranscribe } from "../lib/api";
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
  | "ended";

const QUICK_REPLIES = [
  "Haan",
  "Nahi",
  "Dhanyavaad",
  "Ek minute rukiye",
  "Mujhe doctor se milna hai",
  "Main baad mein call karunga",
];

export function Call() {
  const { profile, status, activeContact, setScreen, setProfile } = useStore();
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

  const lang = profile!.lang;
  const callerName = activeContact?.name || "Caller";

  function push(line: CallLine) {
    linesRef.current = [...linesRef.current, line];
    setLines(linesRef.current);
  }

  // ---- Connect: greet the caller in a neutral voice ----
  useEffect(() => {
    const intro = `Namaste, main Saaf Awaaz hoon. ${profile!.name} ji ki awaaz saaf karke aap tak pahuncha rahi hoon. Kripya thoda dheere bolein.`;
    push({ who: "system", text: intro });
    speak(intro, lang).then(() => setPhase("idle"));
    return () => {
      cleanupTurn();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- "Caller waiting" nudge: >4s while the user is busy ----
  // While the user is still speaking ("listening") we must NOT play audio: on
  // some devices the speaker bleeds into the mic and pollutes the transcript.
  // So during listening we only show an on-screen caption in the caller panel.
  // We actually speak the nudge (with the NEUTRAL voice, per spec — not the
  // cloned user voice) only during confirm/processing phases, and only when the
  // mic is not open.
  const NUDGE = "Ek moment, woh bol rahe hain.";
  function armCallerWait(mode: "listening" | "confirm") {
    clearCallerWait();
    waitTimer.current = setTimeout(() => {
      setCallerWait(NUDGE);
      if (mode === "confirm" && !micOpen.current) {
        speak(NUDGE, lang); // neutral voice, mic is closed — safe to play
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
          setNotice("Bahut shor hai, phone muh ke paas laiye.");
          speak("Bahut shor hai, phone muh ke paas laiye.", lang);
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
    });
    capture.current = h;
    raf.current = requestAnimationFrame(animate);
    h.done.then(async (res) => {
      micOpen.current = false;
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
        if (res.error === "no-recognition")
          setNotice("Is browser mein awaaz nahi chalti. Chrome mein kholiye, ya neeche type karein.");
        else if (res.error === "not-allowed")
          setNotice("Mic ki anumati dijiye.");
        else setNotice("Kuch sunai nahi diya. Dobara boliye.");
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
      });
      if (out.fellBack) setNotice("AI uplabdh nahi — free mode istemaal kiya.");
      handleCleaned(out.cleaned, out.alternative, out.confidence);
    });
  }

  // ---- Decide what to do with a cleaned sentence ----
  function handleCleaned(cleaned: string, alternative: string, confidence: number) {
    if (!cleaned.trim()) {
      setPhase("idle");
      setNotice("Kuch sunai nahi diya. Dobara boliye.");
      return;
    }
    if (confidence >= 0.75) {
      failCount.current = 0;
      if (needsReadback(cleaned)) {
        setPending(cleaned);
        setPhase("confirmNumber");
        armCallerWait("confirm");
        speak(`Aapne kaha: ${cleaned}. Sahi hai?`, lang);
      } else {
        deliver(cleaned);
      }
    } else {
      // Low confidence — ask the user to pick.
      setGuess({ a: cleaned, b: alternative || cleaned });
      setPhase("confirmLow");
      armCallerWait("confirm");
      speak("Kya aapne yeh kaha?", lang);
    }
  }

  // ---- Speak a confirmed sentence to the caller ----
  async function deliver(text: string) {
    clearCallerWait();
    setPhase("speaking");
    push({ who: "you", text, ok: true });
    // Learn the accent: add every confirmed sentence to the profile.
    learnPhrase(text);
    const { fellBack } = await speakToCaller(text, profile!, status);
    if (fellBack) setNotice("Cloned voice uplabdh nahi — browser awaaz istemaal ki.");
    setPhase("idle");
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
      setNotice("Theek hai, dobara boliye.");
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
        setNotice("In mein se chuniye, ya type karein.");
      } else {
        setPhase("idle");
        setNotice("Theek hai, dobara boliye.");
      }
      return;
    }
    const text = choice === "first" ? guess.a : guess.b;
    failCount.current = 0;
    setGuess(null);
    if (needsReadback(text)) {
      setPending(text);
      setPhase("confirmNumber");
      speak(`Aapne kaha: ${text}. Sahi hai?`, lang);
    } else {
      deliver(text);
    }
  }

  // Listen for a short yes/no or choice during a confirm phase.
  function confirmByVoice(kind: "number" | "low") {
    micOpen.current = true;
    clearCallerWait(); // don't play the nudge into an open mic
    const h = startCapture(lang, { onInterim: () => {}, record: false });
    h.done.then((res) => {
      micOpen.current = false;
      if (kind === "number") onConfirmNumber(isYes(res.text));
      else {
        const c = parseChoice(res.text);
        if (c) onPickLow(c);
      }
    });
  }

  // ---- Caller turn ----
  function startCallerTurn() {
    setCallerCaption("");
    setPhase("callerTurn");
    micOpen.current = true;
    clearCallerWait();
    const h = startCapture(lang, { onInterim: setCallerCaption, record: status.openai });
    h.done.then(async (res) => {
      micOpen.current = false;
      let text = res.text;
      if (status.openai && res.audio && !text) {
        text = (await enhancedTranscribe(res.audio, lang === "en" ? "en" : "hi")) || "";
      }
      if (!text.trim()) {
        setCallerCaption("[samajh nahi aaya]");
        push({ who: "caller", text: "[samajh nahi aaya]" });
        speak("Kripya dobara boliye.", lang); // relay back to caller
      } else {
        setCallerCaption(text);
        push({ who: "caller", text });
      }
      setPhase("idle");
    });
  }

  // ---- End call + summary ----
  async function endCall() {
    cleanupTurn();
    stopSpeaking();
    setPhase("ended");
    const youLines = linesRef.current.filter((l) => l.who === "you").map((l) => l.text);
    const allLines = linesRef.current
      .filter((l) => l.who !== "system")
      .map((l) => `${l.who === "you" ? profile!.name : callerName}: ${l.text}`);

    let sum = youLines.slice(-2).join(" ") || "Koi baat-cheet nahi hui.";
    if (status.openai && allLines.length > 0) {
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
      <div className="space-y-6 text-center pt-4 animate-fadeInUp">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-good/15 text-5xl animate-pop">
          ✅
        </div>
        <div>
          <h1 className="text-2xl font-bold text-ink">Call khatam</h1>
          <p className="sub mt-1">{callerName} ke saath baat-cheet poori hui.</p>
        </div>
        <div className="card p-5 text-left">
          <div className="sub mb-1">Summary / सारांश</div>
          <div className="text-lg leading-relaxed">{summary}</div>
        </div>
        <button className="btn-primary w-full text-xl" onClick={() => setScreen("home")}>
          🏠 Home par jaayein
        </button>
      </div>
    );
  }

  const youLatest = [...lines].reverse().find((l) => l.who === "you");
  const sysLatest = [...lines].reverse().find((l) => l.who === "system");

  // Human-readable live status for the call header.
  const statusMap: Record<Phase, { text: string; tone: string }> = {
    connecting: { text: "Jod rahe hain…", tone: "bg-amber-400" },
    idle: { text: "Jude hue", tone: "bg-good" },
    listening: { text: "Aap bol rahe hain", tone: "bg-brand live-dot" },
    processing: { text: "Saaf kar raha hoon…", tone: "bg-brand live-dot" },
    confirmNumber: { text: "Pushti karein", tone: "bg-warn" },
    confirmLow: { text: "Pushti karein", tone: "bg-warn" },
    quickReplies: { text: "Chuniye", tone: "bg-warn" },
    speaking: { text: "Caller ko bata raha hoon", tone: "bg-accent live-dot" },
    callerTurn: { text: "Caller bol rahe hain", tone: "bg-accent live-dot" },
    ended: { text: "Khatam", tone: "bg-slate-400" },
  };
  const st = statusMap[phase];

  return (
    <div className="space-y-4">
      {/* Call header */}
      <div className="card p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand/10 text-2xl">
            {activeContact?.emoji || "📞"}
          </span>
          <div className="min-w-0">
            <div className="text-lg font-bold truncate">{callerName}</div>
            <div className="flex items-center gap-1.5 text-sm text-muted">
              <span className={`h-2 w-2 rounded-full ${st.tone}`} />
              {st.text}
            </div>
          </div>
        </div>
        <button className="btn-danger px-5 py-3 text-base shrink-0" onClick={endCall}>
          ⬛ End
        </button>
      </div>

      {notice && <Notice kind="warn">{notice}</Notice>}

      {/* Two panels */}
      <div className="grid grid-cols-1 gap-3">
        {/* Caller panel */}
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="chip bg-accent/10 text-accent">🎧 Caller</span>
            <span className="sub">{callerName}</span>
          </div>
          <div className="text-lg min-h-[2.25rem] leading-snug">
            {phase === "callerTurn"
              ? callerCaption || <span className="text-muted italic">…sun raha hoon</span>
              : callerCaption || sysLatest?.text || <span className="text-muted">—</span>}
          </div>
          {callerWait && (
            <div className="mt-2 rounded-xl bg-slate-100 px-3 py-2 text-sm italic text-muted">
              💬 {callerWait}
            </div>
          )}
          <button
            className="btn-ghost w-full mt-3"
            disabled={phase === "listening" || phase === "callerTurn"}
            onClick={startCallerTurn}
          >
            🎧 Caller bolo
          </button>
        </div>

        {/* You panel */}
        <div className="rounded-3xl border border-brand/25 bg-gradient-to-br from-indigo-50 to-blue-50 p-4 shadow-soft">
          <div className="flex items-center gap-2 mb-2">
            <span className="chip bg-brand/15 text-brand">🗣️ You</span>
            <span className="sub">{profile!.name}</span>
          </div>
          <div className="text-xl font-semibold min-h-[2.25rem] leading-snug">
            {phase === "listening" ? (
              interim || <span className="text-muted font-normal italic">…boliye</span>
            ) : youLatest ? (
              <span>{youLatest.text} <span className="text-good">✓</span></span>
            ) : (
              <span className="text-muted">—</span>
            )}
          </div>

          {(phase === "listening" || phase === "idle" || phase === "processing") && (
            <>
              <div className="my-2">
                <Waveform level={level} active={phase === "listening"} />
              </div>
              {phase === "processing" ? (
                <button className="btn-primary w-full" disabled>
                  <span className="h-3 w-3 rounded-full bg-white live-dot" /> Saaf kar raha hoon…
                </button>
              ) : (
                <button
                  className={`btn-primary w-full text-xl ${phase === "listening" ? "mic-live" : ""}`}
                  onClick={phase === "listening" ? () => capture.current?.stop() : startUserTurn}
                >
                  {phase === "listening" ? (
                    <>
                      <span className="h-3 w-3 rounded-full bg-white live-dot" /> Bol rahe hain… (dabaa kar roko)
                    </>
                  ) : (
                    <>🎤 Bolo</>
                  )}
                </button>
              )}
            </>
          )}

          {phase === "speaking" && (
            <Notice kind="info">🔊 Caller ko bataya ja raha hai…</Notice>
          )}
        </div>
      </div>

      {/* Number read-back confirmation */}
      {phase === "confirmNumber" && (
        <Notice kind="warn">
          <div className="font-semibold mb-2">Aapne kaha: “{pending}”. Sahi hai?</div>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-good" onClick={() => onConfirmNumber(true)}>
              ✓ Haan, bhejo
            </button>
            <button className="btn-ghost" onClick={() => onConfirmNumber(false)}>
              ✗ Nahi
            </button>
          </div>
          <button className="sub underline mt-2" onClick={() => confirmByVoice("number")}>
            🎤 Awaaz se Haan/Nahi
          </button>
        </Notice>
      )}

      {/* Low-confidence correction */}
      {phase === "confirmLow" && guess && (
        <Notice kind="warn">
          <div className="font-semibold mb-2">Kya aapne yeh kaha?</div>
          <div className="grid gap-3">
            <button className="btn-primary text-lg" onClick={() => onPickLow("first")}>
              1️⃣ {guess.a}
            </button>
            <button className="btn-ghost text-lg" onClick={() => onPickLow("second")}>
              2️⃣ {guess.b}
            </button>
            <button className="btn-ghost" onClick={() => onPickLow("no")}>
              ✗ Nahi, dobara
            </button>
          </div>
          <button className="sub underline mt-2" onClick={() => confirmByVoice("low")}>
            🎤 “Pehla”, “Doosra” ya “Nahi” boliye
          </button>
        </Notice>
      )}

      {/* Quick replies after 2 failed tries */}
      {phase === "quickReplies" && (
        <Notice kind="info">
          <div className="font-semibold mb-2">In mein se chuniye:</div>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_REPLIES.map((q) => (
              <button key={q} className="btn-ghost text-base py-3" onClick={() => deliver(q)}>
                {q}
              </button>
            ))}
          </div>
          <TypeReply onSend={(t) => deliver(t)} />
        </Notice>
      )}

      {/* Transcript log */}
      <details className="card px-4 py-3 text-base">
        <summary className="sub cursor-pointer select-none font-medium">
          💬 Poori baat-cheet / Full transcript
        </summary>
        <div className="mt-3 space-y-2">
          {lines.length === 0 && <div className="sub">Abhi koi baat nahi hui.</div>}
          {lines.map((l, i) => {
            const who = l.who === "you" ? profile!.name : l.who === "caller" ? callerName : "Saaf Awaaz";
            const mine = l.who === "you";
            return (
              <div key={i} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-base ${
                    mine
                      ? "bg-brand text-white rounded-br-md"
                      : l.who === "caller"
                      ? "bg-white border border-slate-200 rounded-bl-md"
                      : "bg-slate-100 text-muted text-sm"
                  }`}
                >
                  <div className={`text-xs font-semibold mb-0.5 ${mine ? "text-white/80" : "text-muted"}`}>
                    {who}
                  </div>
                  <div>{l.text} {l.ok && (mine ? "✓" : "")}</div>
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}

function TypeReply({ onSend }: { onSend: (t: string) => void }) {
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
        className="flex-1 rounded-xl border-2 border-slate-300 px-4 py-3 text-lg"
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="Yahan likhein…"
      />
      <button className="btn-primary" type="submit">
        Bhejo
      </button>
    </form>
  );
}
