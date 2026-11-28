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
          className={`btn-primary w-full text-xl ${listening ? "mic-live bg-brandDark" : ""}`}
          onClick={listening ? stop : start}
        >
          {listening ? "🎙️ Sun raha hoon… (rukne ke liye dabaayein)" : `🎤 ${label}`}
        </button>
      )}

      {interim && <p className="text-lg text-slate-600 italic">“{interim}”</p>}
      {err && <p className="text-base text-bad">{err}</p>}

      <button className="sub underline" onClick={() => setShowType((v) => !v)}>
        {showType ? "Awaaz se boliye / Use voice" : "Type karein / Type instead"}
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
            className="flex-1 rounded-xl border-2 border-slate-300 px-4 py-3 text-lg"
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
