import { useEffect, useRef, useState } from "react";
import { useStore, TRAINING_PHRASES } from "../store";
import { VoiceButton } from "../components/VoiceButton";
import { Title, Notice, Waveform, HeroMark } from "../components/Shared";
import { speak } from "../lib/speech";
import { extractName, isYes, isNo, parseLang } from "../lib/intent";
import { startCapture } from "../lib/capture";
import { enhancedClone } from "../lib/api";
import type { Lang, Profile, ProfilePhrase } from "../lib/types";

type Step = "welcome" | "name" | "confirmName" | "lang" | "confirmLang" | "train" | "cloning" | "done";

// Which of the 3 progress stages a step belongs to.
const STAGE: Partial<Record<Step, number>> = {
  name: 1, confirmName: 1, lang: 2, confirmLang: 2, train: 3,
};

function StepDots({ active }: { active: number }) {
  const labels = ["Naam", "Bhasha", "Abhyaas"];
  return (
    <div className="flex items-center justify-center gap-2" aria-label={`Step ${active} of 3`}>
      {labels.map((l, i) => {
        const n = i + 1;
        const on = n <= active;
        return (
          <div key={l} className="flex items-center gap-2">
            <div
              className={`chip ${on ? "bg-brand text-white" : "bg-surface text-muted border border-line"}`}
            >
              <span className={`h-2 w-2 rounded-full ${on ? "bg-white" : "bg-muted/40"}`} />
              {l}
            </div>
            {i < labels.length - 1 && <div className={`h-0.5 w-4 rounded ${n < active ? "bg-brand" : "bg-line"}`} />}
          </div>
        );
      })}
    </div>
  );
}

export function Setup() {
  const { status, setProfile, setScreen } = useStore();
  const [step, setStep] = useState<Step>("welcome");
  const [name, setName] = useState("");
  const [lang, setLang] = useState<Lang>("both");
  const [phrases, setPhrases] = useState<ProfilePhrase[]>([]);
  const samples = useRef<Blob[]>([]);

  // Speak the prompt for each step (requires a prior user gesture, which the
  // welcome "Shuru karein" button provides).
  useEffect(() => {
    if (step === "name") speak("Aapka naam kya hai?", lang);
    else if (step === "confirmName") speak(`Aapka naam ${name} hai? Haan ya nahi?`, lang);
    else if (step === "lang") speak("Apni bhasha chuniye. Hindi, English ya dono.", lang);
    else if (step === "confirmLang")
      speak(`Aapne ${langLabel(lang)} chuna. Haan ya nahi?`, lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function finishSetup(allPhrases: ProfilePhrase[], voiceId?: string) {
    const profile: Profile = { name: name || "User", lang, phrases: allPhrases, voiceId };
    setProfile(profile);
    setScreen("home");
  }

  async function afterTraining(allPhrases: ProfilePhrase[]) {
    setPhrases(allPhrases);
    // Enhanced mode: try to build a voice clone from the recorded samples.
    if (status.elevenlabs && samples.current.length > 0) {
      setStep("cloning");
      const voiceId = await enhancedClone(samples.current, name || "Saaf Awaaz User");
      finishSetup(allPhrases, voiceId || undefined);
    } else {
      finishSetup(allPhrases);
    }
  }

  const stage = STAGE[step];

  return (
    <div className="space-y-6">
      {stage && <StepDots active={stage} />}

      {step === "welcome" && (
        <div className="space-y-7 text-center pt-2">
          <HeroMark />
          <div className="space-y-3">
            <h1 className="text-2xl font-bold leading-tight text-ink">
              Saaf Awaaz mein<br />aapka swagat hai
            </h1>
            <p className="text-base text-muted max-w-sm mx-auto">
              Aaram se boliye — hum aapki awaaz saaf karke saamne waale ko clearly sunaate hain.
            </p>
          </div>

          <div className="card p-5 text-left space-y-3">
            {[
              ["🗣️", "Aap normal boliye"],
              ["✨", "Hum use saaf karte hain"],
              ["🔊", "Saamne waale ko clear jaata hai"],
            ].map(([icon, text]) => (
              <div key={text} className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-xl">
                  {icon}
                </span>
                <span className="text-base font-medium">{text}</span>
              </div>
            ))}
          </div>

          <button
            className="btn-primary w-full text-xl"
            onClick={() => {
              speak("Namaste! Chaliye shuru karte hain.", lang);
              setStep("name");
            }}
          >
            Shuru karein / Start →
          </button>
          <p className="sub">Bol kar ya tap karke jawaab dein — dono chalega.</p>
        </div>
      )}

      {step === "name" && (
        <div className="space-y-5 animate-fadeInUp">
          <div className="card p-6 text-center space-y-1">
            <div className="text-4xl">👋</div>
            <Title hi="Aapka naam kya hai?" en="What is your name?" center />
          </div>
          <VoiceButton
            lang={lang}
            label="Apna naam boliye"
            onResult={(t) => {
              setName(extractName(t));
              setStep("confirmName");
            }}
          />
        </div>
      )}

      {step === "confirmName" && (
        <div className="space-y-5 animate-fadeInUp">
          <div className="card p-6 text-center space-y-2">
            <div className="sub">Aapka naam</div>
            <div className="text-2xl font-bold text-brandText">{name || "—"}</div>
            <div className="sub">Sahi hai? Haan ya Nahi.</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-good text-xl" onClick={() => setStep("lang")}>
              ✓ Haan
            </button>
            <button className="btn-ghost text-xl" onClick={() => setStep("name")}>
              ✗ Nahi
            </button>
          </div>
          <VoiceButton
            lang={lang}
            label="Haan ya Nahi boliye"
            onResult={(t) => {
              if (isYes(t)) setStep("lang");
              else if (isNo(t)) setStep("name");
            }}
          />
        </div>
      )}

      {step === "lang" && (
        <div className="space-y-5 animate-fadeInUp">
          <Title hi="Apni bhasha chuniye" en="Choose your language" center />
          <div className="grid gap-3">
            {([
              ["hi", "🇮🇳", "Hindi"],
              ["en", "🔤", "English"],
              ["both", "🔀", "Dono (Hinglish)"],
            ] as [Lang, string, string][]).map(([l, icon, text]) => (
              <button
                key={l}
                className="btn-ghost text-xl justify-start"
                onClick={() => {
                  setLang(l);
                  setStep("confirmLang");
                }}
              >
                <span className="text-2xl">{icon}</span> {text}
              </button>
            ))}
          </div>
          <VoiceButton
            lang={lang}
            label="Bhasha boliye"
            onResult={(t) => {
              const l = parseLang(t);
              if (l) {
                setLang(l);
                setStep("confirmLang");
              }
            }}
          />
        </div>
      )}

      {step === "confirmLang" && (
        <div className="space-y-5 animate-fadeInUp">
          <div className="card p-6 text-center space-y-2">
            <div className="sub">Chuni gayi bhasha</div>
            <div className="text-2xl font-bold text-brandText">{langLabel(lang)}</div>
            <div className="sub">Sahi hai? Haan ya Nahi.</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-good text-xl" onClick={() => setStep("train")}>
              ✓ Haan
            </button>
            <button className="btn-ghost text-xl" onClick={() => setStep("lang")}>
              ✗ Nahi
            </button>
          </div>
          <VoiceButton
            lang={lang}
            label="Haan ya Nahi boliye"
            onResult={(t) => {
              if (isYes(t)) setStep("train");
              else if (isNo(t)) setStep("lang");
            }}
          />
        </div>
      )}

      {step === "train" && (
        <TrainStep
          lang={lang}
          userName={name}
          recordClone={status.elevenlabs}
          onSample={(b) => samples.current.push(b)}
          onDone={afterTraining}
        />
      )}

      {step === "cloning" && (
        <div className="space-y-5 text-center pt-6">
          <div className="text-6xl animate-pulse">🎚️</div>
          <Title hi="Aapki awaaz taiyaar ho rahi hai…" en="Creating your voice clone…" center />
          <Notice kind="info">Ek minute rukiye.</Notice>
        </div>
      )}
    </div>
  );
}

function langLabel(l: Lang): string {
  return l === "hi" ? "Hindi" : l === "en" ? "English" : "Dono (Hinglish)";
}

// ---- Training sub-step: show 10 phrases, capture what the recogniser hears ----

function TrainStep({
  lang,
  userName,
  recordClone,
  onSample,
  onDone,
}: {
  lang: Lang;
  userName: string;
  recordClone: boolean;
  onSample: (b: Blob) => void;
  onDone: (phrases: ProfilePhrase[]) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [heard, setHeard] = useState<ProfilePhrase[]>([]);
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [lastHeard, setLastHeard] = useState("");
  const capture = useRef<ReturnType<typeof startCapture> | null>(null);
  const raf = useRef<number | null>(null);

  // Personalise the sample phrases: the template says "Ramesh"; use the user's
  // actual name so training matches what they will really say on a call.
  const phrases = TRAINING_PHRASES.map((p) =>
    userName ? p.replace(/Ramesh/g, userName) : p
  );
  const phrase = phrases[idx];
  const progress = Math.round(((idx) / TRAINING_PHRASES.length) * 100);

  // Speak the phrase when it appears.
  useEffect(() => {
    speak(phrase, lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  function animate() {
    if (capture.current) setLevel(capture.current.level());
    raf.current = requestAnimationFrame(animate);
  }

  function startListening() {
    setListening(true);
    setLastHeard("");
    const h = startCapture(lang, { onInterim: setLastHeard, record: recordClone });
    capture.current = h;
    raf.current = requestAnimationFrame(animate);
    h.done.then((res) => {
      setListening(false);
      if (raf.current) cancelAnimationFrame(raf.current);
      setLevel(0);
      if (res.audio && recordClone) onSample(res.audio);
      // Save what was heard (even if empty — we keep the correct text mapping).
      setLastHeard(res.text);
    });
  }

  function save(skip = false) {
    const entry: ProfilePhrase = { text: phrase, heard: skip ? phrase : lastHeard || phrase };
    const next = [...heard, entry];
    setHeard(next);
    setLastHeard("");
    if (idx + 1 >= TRAINING_PHRASES.length) onDone(next);
    else setIdx(idx + 1);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Title hi="Thoda abhyaas" en="Repeat each phrase so we learn your voice." />
        <span className="chip bg-brand/10 text-brandText shrink-0">
          {idx + 1} / {TRAINING_PHRASES.length}
        </span>
      </div>

      {/* progress bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand to-brand2 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="card p-6 text-center">
        <div className="sub mb-2">Yeh boliye</div>
        <div className="text-2xl font-bold leading-snug">“{phrase}”</div>
        <button
          className="sub underline underline-offset-2 mt-3 hover:text-brandText transition"
          onClick={() => speak(phrase, lang)}
        >
          🔊 Dobara suniye
        </button>
      </div>

      <Waveform level={level} active={listening} />

      {lastHeard && !listening && (
        <Notice kind="info">
          Suna gaya / Heard: <span className="font-semibold">“{lastHeard}”</span>
        </Notice>
      )}

      <button
        className={`btn-primary w-full text-xl ${listening ? "mic-live" : ""}`}
        onClick={listening ? () => capture.current?.stop() : startListening}
      >
        {listening ? (
          <>
            <span className="h-3 w-3 rounded-full bg-white live-dot" /> Sun raha hoon…
          </>
        ) : (
          <>🎤 Phrase boliye</>
        )}
      </button>

      <div className="grid grid-cols-2 gap-3">
        <button className="btn-good" disabled={listening} onClick={() => save(false)}>
          Aage badhein →
        </button>
        <button className="btn-ghost" disabled={listening} onClick={() => save(true)}>
          Skip
        </button>
      </div>
    </div>
  );
}
