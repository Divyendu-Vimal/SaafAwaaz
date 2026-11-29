import { useRef, useState } from "react";
import type { Lang } from "../lib/types";
import { listen, hasSpeechRecognition, type RecognitionController } from "../lib/speech";

// A big press-to-talk button. Listens with the browser recogniser, shows interim
// text, and falls back to a typing box when recognition is unavailable or the
// mic is blocked.
export function VoiceButton({
  lang,
  label,
  onResult,
}: {
  lang: Lang;
  label: string;
  onResult: (text: string) => void;
}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [showType, setShowType] = useState(!hasSpeechRecognition());
  const ctrl = useRef<RecognitionController | null>(null);

  const start = () => {
    setErr(null);
    setInterim("");
    setListening(true);
    ctrl.current = listen(lang, {
      onInterim: setInterim,
      onFinal: (t) => {
        setListening(false);
        setInterim("");
        if (t.trim()) onResult(t.trim());
        else setErr("Kuch sunai nahi diya. Dobara boliye.");
      },
      onError: (kind) => {
        setListening(false);
        if (kind === "no-recognition") {
          setShowType(true);
          setErr("Is browser mein awaaz kaam nahi karti. Chrome mein kholiye.");
        } else if (kind === "not-allowed" || kind === "service-not-allowed") {
          setErr("Mic ki anumati dijiye (browser ke address bar mein 🔒 → Microphone → Allow).");
        } else if (kind === "no-speech") {
          setErr("Kuch sunai nahi diya. Dobara boliye.");
        } else {
          setErr("Dobara koshish kijiye.");
        }
      },
    });
  };

  const stop = () => {
    ctrl.current?.stop();
  };

  return (
    <div className="space-y-3">
      {!showType && (
        <button
          className={`btn-primary w-full text-xl ${listening ? "mic-live" : ""}`}
          onClick={listening ? stop : start}
        >
          {listening ? (
            <>
              <span className="h-3 w-3 rounded-full bg-white live-dot" />
              Sun raha hoon… (rukne ke liye dabaayein)
            </>
          ) : (
            <>🎤 {label}</>
          )}
        </button>
      )}

      {interim && (
        <p className="rounded-2xl bg-brand/10 border border-brand/20 px-4 py-3 text-lg text-brandText italic">
          “{interim}”
        </p>
      )}
      {err && (
        <p className="rounded-2xl bg-bad/10 border border-bad/30 px-4 py-3 text-base text-badText">{err}</p>
      )}

      <button
        className="sub underline underline-offset-2 hover:text-brandText transition"
        onClick={() => setShowType((v) => !v)}
      >
        {showType ? "⬅ Awaaz se boliye / Use voice" : "⌨️ Type karein / Type instead"}
      </button>

      {showType && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) {
              onResult(typed.trim());
              setTyped("");
            }
          }}
        >
          <input
            className="input flex-1"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Yahan likhein…"
            autoFocus
          />
          <button className="btn-primary" type="submit">
            Theek
          </button>
        </form>
      )}
    </div>
  );
}
