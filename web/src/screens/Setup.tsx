import { useEffect, useRef, useState } from "react";
import { useStore, TRAINING_PHRASES } from "../store";
import { VoiceButton } from "../components/VoiceButton";
import { Title, Notice, Waveform } from "../components/Shared";
import { speak } from "../lib/speech";
import { extractName, isYes, isNo, parseLang } from "../lib/intent";
import { startCapture } from "../lib/capture";
import { enhancedClone } from "../lib/api";
import type { Lang, Profile, ProfilePhrase } from "../lib/types";

type Step = "welcome" | "name" | "confirmName" | "lang" | "confirmLang" | "train" | "cloning" | "done";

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

  return (
    <div className="space-y-6">
      {step === "welcome" && (
        <div className="space-y-6 text-center">
          <div className="text-6xl">🗣️➡️🔊</div>
          <Title
            hi="Saaf Awaaz mein aapka swagat hai"
            en="Speak normally — we clean it up and say it clearly to the other person."
          />
          <p className="text-lg text-slate-600">
            Pehle thodi setup. Aap bol kar jawaab de sakte hain, ya tap bhi kar sakte hain.
          </p>
          <button
            className="btn-primary w-full text-xl"
            onClick={() => {
              speak("Namaste! Chaliye shuru karte hain.", lang);
              setStep("name");
            }}
          >
            Shuru karein / Start
          </button>
        </div>
      )}

      {step === "name" && (
        <div className="space-y-4">
          <Title hi="Aapka naam kya hai?" en="What is your name?" />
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
        <div className="space-y-4">
          <Title hi={`Aapka naam ${name} hai?`} en="Is this your name? Say Haan or Nahi." />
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
        <div className="space-y-4">
          <Title hi="Apni bhasha chuniye" en="Choose your language" />
          <div className="grid gap-3">
            {(["hi", "en", "both"] as Lang[]).map((l) => (
              <button
                key={l}
                className="btn-ghost text-xl"
                onClick={() => {
                  setLang(l);
                  setStep("confirmLang");
                }}
              >
                {langLabel(l)}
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
        <div className="space-y-4">
          <Title hi={`Bhasha: ${langLabel(lang)}. Sahi hai?`} en="Correct? Say Haan or Nahi." />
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
        <div className="space-y-4 text-center">
          <div className="text-5xl animate-pulse">🎚️</div>
          <Title hi="Aapki awaaz taiyaar ho rahi hai…" en="Creating your voice clone…" />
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
      <Title
        hi={`Abhyaas ${idx + 1} / ${TRAINING_PHRASES.length}`}
        en="Repeat each phrase so we learn how you say it."
      />
      <div className="rounded-2xl bg-white border-2 border-slate-200 p-5 text-center">
        <div className="text-2xl font-bold">{phrase}</div>
        <button className="sub underline mt-2" onClick={() => speak(phrase, lang)}>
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
        className={`btn-primary w-full text-xl ${listening ? "mic-live bg-brandDark" : ""}`}
        onClick={listening ? () => capture.current?.stop() : startListening}
      >
        {listening ? "🎙️ Sun raha hoon…" : "🎤 Phrase boliye"}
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
