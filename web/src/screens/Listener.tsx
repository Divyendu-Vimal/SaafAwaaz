import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { Icon, Notice, MicOrb } from "../components/Shared";
import { Session, type Msg } from "../lib/session";
import { PcmPlayer } from "../lib/audio";
import { playBlob, stopBlob } from "../lib/voice";
import { speak, stopSpeaking, listen, hasSpeechRecognition } from "../lib/speech";
import { LANG_NAMES, tr } from "../lib/i18n";
import type { Lang } from "../lib/types";

// The other person's screen. Works in any browser, with no account and no app.
// They hear the speaker's cleaned voice, see it as large captions, and can reply.
type State = "enter" | "connecting" | "live" | "ended";

export function Listener() {
  const { joinCode, setScreen, setUiLang, lang, profile } = useStore();
  const [code, setCode] = useState(joinCode);
  const [state, setState] = useState<State>("enter");
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [caption, setCaption] = useState("");
  const [raw, setRaw] = useState(false);
  const [talking, setTalking] = useState(false);
  const [sent, setSent] = useState("");
  const session = useRef<Session | null>(null);
  const lastAudio = useRef<Blob | null>(null);
  const [hasAudio, setHasAudio] = useState(false);
  const [blocked, setBlocked] = useState(false); // browser refused to autoplay

  function hear(blob: Blob) {
    void playBlob(blob).then((ok) => setBlocked(!ok));
  }
  const player = useRef<PcmPlayer | null>(null);
  const rec = useRef<ReturnType<typeof listen> | null>(null);
  const speakerLang = useRef<Lang>("en");
  const t = (k: Parameters<typeof tr>[1], v?: Record<string, string | number>) => tr(lang, k, v);

  useEffect(() => {
    return () => {
      session.current?.close();
      player.current?.close();
      stopSpeaking();
    };
  }, []);

  function join() {
    if (code.length !== 6) return;
    setErr(null);
    setState("connecting");
    player.current = new PcmPlayer();
    session.current = Session.join(code, {
      onConnected: () => setState("live"),
      onClosed: () => setState("ended"),
      onError: (k) => {
        setErr(k === "bad-code" ? t("badCode") : t("brokerDown"));
        setState("enter");
      },
      onMessage: (m: Msg) => {
        switch (m.t) {
          case "hello":
            setName(m.name);
            speakerLang.current = m.lang;
            break;
          case "text":
            setCaption(m.text);
            break;
          case "say":
            setCaption(m.text);
            void speak(m.text, m.lang);
            break;
          case "audio": {
            const blob = new Blob([m.data], { type: m.mime });
            lastAudio.current = blob;
            setHasAudio(true);
            hear(blob);
            break;
          }
          case "pcm":
            player.current?.play(new Int16Array(m.data));
            break;
          case "flush":
            player.current?.flush();
            stopSpeaking();
            stopBlob();
            break;
          case "raw":
            setRaw(m.on);
            break;
          case "end":
            setState("ended");
            break;
        }
      },
    });
  }

  function toggleReply() {
    const s = session.current;
    if (!s) return;
    if (!talking) {
      setTalking(true);
      setSent("");
      s.setTalking(true); // their voice goes to the speaker
      s.send({ t: "talking", on: true });
      if (hasSpeechRecognition()) {
        rec.current = listen(speakerLang.current, {
          onInterim: setSent,
          onFinal: (txt) => {
            if (txt.trim()) s.send({ t: "caption", text: txt.trim() });
            setSent(txt.trim());
            s.setTalking(false);
            s.send({ t: "talking", on: false });
            setTalking(false);
          },
          onError: () => {
            s.setTalking(false);
            s.send({ t: "talking", on: false });
            setTalking(false);
          },
        });
      }
    } else {
      rec.current?.stop();
      s.setTalking(false);
      s.send({ t: "talking", on: false });
      setTalking(false);
    }
  }

  function leave() {
    session.current?.close();
    // Remove ?join from the address so a reload doesn't rejoin.
    history.replaceState(null, "", location.pathname);
    setScreen(profile ? "home" : "setup");
    if (!profile) location.reload();
  }

  const who = name || t("listenerLabel");

  return (
    <div className="flex flex-col gap-5 min-h-[calc(100dvh-1.5rem)]">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white">
            <Icon name="headset" className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold">{t("listenerLabel")}</span>
        </div>
        <div className="flex gap-1" role="radiogroup" aria-label="Language">
          {(["hi", "en", "both"] as Lang[]).map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={l === lang}
              onClick={() => setUiLang(l)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                l === lang ? "bg-brand text-white" : "border border-line bg-surface text-muted"
              }`}
            >
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
      </div>

      {(state === "enter" || state === "connecting") && (
        <div className="card px-5 py-8 space-y-5 text-center animate-fadeInUp">
          <h1 className="text-2xl font-bold">{t("joinCall")}</h1>
          <p className="sub">{t("enterCode")}</p>
          <input
            inputMode="numeric"
            autoFocus
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            onKeyDown={(e) => e.key === "Enter" && join()}
            placeholder="······"
            aria-label={t("enterCode")}
            className="input w-full text-center text-4xl font-bold tracking-[0.3em] tabular-nums"
          />
          {err && <Notice kind="bad">{err}</Notice>}
          <button className="btn-primary w-full text-xl" disabled={code.length !== 6 || state === "connecting"} onClick={join}>
            {state === "connecting" ? t("connectingGuest") : t("joinBtn")}
          </button>
        </div>
      )}

      {state === "live" && (
        <>
          <p className="text-sm text-muted leading-relaxed">{t("assistNote")}</p>
          <section className="card flex-1 p-6 flex flex-col justify-center gap-3 min-h-[12rem]">
            <p className="eyebrow">{t("listenerTitle", { name: who })}</p>
            {raw ? (
              <p className="flex items-center gap-2 text-xl font-semibold text-accentText">
                <Icon name="mic" className="h-6 w-6" /> {t("speakerRaw", { name: who })}
              </p>
            ) : caption ? (
              <p key={caption} className="text-3xl font-semibold leading-snug animate-fadeInUp">{caption}</p>
            ) : (
              <p className="text-xl text-muted">{t("listenerWaiting", { name: who })}</p>
            )}
            {!raw && hasAudio && (
              <button
                className={`${blocked ? "btn-primary" : "btn-ghost"} mt-2 self-start`}
                onClick={() => lastAudio.current && hear(lastAudio.current)}
              >
                <Icon name="speaker" className="h-5 w-5" /> {blocked ? t("tapToHear") : t("replay")}
              </button>
            )}
          </section>

          <div className="flex flex-col items-center gap-3 pb-2">
            {sent && <p className="rounded-2xl bg-surface2 px-4 py-2 text-lg italic">“{sent}”</p>}
            <MicOrb live={talking} onClick={toggleReply} label={t("replyBtn")} size="h-24 w-24" />
            <p className="text-base font-semibold">{talking ? t("replyStop") : t("replyBtn")}</p>
            <p className="sub text-center">{t("replyHint", { name: who })}</p>
            <button className="btn-ghost mt-2" onClick={leave}>
              <Icon name="phoneOff" className="h-5 w-5" /> {t("leave")}
            </button>
          </div>
        </>
      )}

      {state === "ended" && (
        <div className="card px-5 py-10 text-center space-y-5 animate-fadeInUp">
          <h1 className="text-2xl font-bold">{t("listenerEnded")}</h1>
          <button className="btn-primary w-full" onClick={leave}>
            {t("goHome")}
          </button>
        </div>
      )}
    </div>
  );
}
