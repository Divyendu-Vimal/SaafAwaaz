import { useRef, useState } from "react";
import type { Lang } from "../lib/types";
import { MicOrb, Icon } from "./Shared";
import { tr } from "../lib/i18n";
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
        else setErr(tr(lang, "errNoSpeech"));
      },
      onError: (kind) => {
        setListening(false);
        if (kind === "no-recognition") {
          setShowType(true);
          setErr(tr(lang, "errNoRecog"));
        } else if (kind === "not-allowed" || kind === "service-not-allowed") {
          setErr(tr(lang, "errMic"));
        } else if (kind === "no-speech") {
          setErr(tr(lang, "errNoSpeech"));
        } else {
          setErr(tr(lang, "errRetry"));
        }
      },
    });
  };

  const stop = () => {
    ctrl.current?.stop();
  };

  return (
    <div className="space-y-4">
      {!showType && (
        <div className="flex flex-col items-center gap-3">
          <MicOrb
            live={listening}
            onClick={listening ? stop : start}
            label={listening ? "Stop listening" : label}
            size="h-24 w-24"
          />
          <p className={`text-base font-semibold ${listening ? "text-accentText" : "text-ink"}`}>
            {listening ? tr(lang, "tapStop") : label}
          </p>
        </div>
      )}

      {interim && (
        <p className="rounded-2xl bg-surface2 px-4 py-3 text-lg text-ink italic text-center">“{interim}”</p>
      )}
      {err && (
        <p className="rounded-2xl bg-bad/10 border border-bad/30 px-4 py-3 text-base text-ink">{err}</p>
      )}

      <div className="flex justify-center">
        <button
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-muted transition hover:text-brandText focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          onClick={() => setShowType((v) => !v)}
        >
          <Icon name={showType ? "mic" : "keyboard"} className="h-5 w-5" />
          {showType ? tr(lang, "useVoice") : tr(lang, "typeInstead")}
        </button>
      </div>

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
            className="input flex-1 min-w-0"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={tr(lang, "typeHere")}
            autoFocus
          />
          <button className="btn-primary" type="submit">
            {tr(lang, "ok")}
          </button>
        </form>
      )}
    </div>
  );
}
