import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../store";
import { VoiceButton } from "../components/VoiceButton";
import { Icon, WaveMark } from "../components/Shared";
import { speak } from "../lib/speech";
import { extractName, isYes, isNo, parseLang } from "../lib/intent";
import { tr, LANG_NAMES, type Key } from "../lib/i18n";
import type { Lang } from "../lib/types";
import { myVoiceId } from "../lib/myVoice";
import { Voice } from "./Voice";

type Step = "splash" | "lang" | "slides" | "name" | "confirmName" | "train" | "ready";

// Which of the 3 progress stages a step belongs to (language → name → practice).
const STAGE: Partial<Record<Step, number>> = { lang: 1, slides: 1, name: 2, confirmName: 2, train: 3 };

// Where "Back" goes from each step.
const BACK: Partial<Record<Step, Step>> = {
  lang: "splash", slides: "lang", name: "slides", confirmName: "name",
};

export function Setup() {
  const { setProfile, setScreen, lang, setUiLang } = useStore();
  const [step, setStep] = useState<Step>("splash");
  const [name, setName] = useState("");
  const [slide, setSlide] = useState(0);
  const [picked, setPicked] = useState(false); // has the user chosen a language yet?
  const t = (k: Key, v?: Record<string, string | number>) => tr(lang, k, v);

  // Speak the prompt for each step (a tap on "Get started" gave us the gesture).
  useEffect(() => {
    if (step === "name") speak(t("spokenName"), lang);
    else if (step === "confirmName") speak(t("spokenConfirmName", { name }), lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function finish() {
    setProfile({ name: name || "User", lang, phrases: [] });
    setScreen("home");
  }

  function chooseLang(l: Lang) {
    setPicked(true);
    setUiLang(l);
    setSlide(0);
    setStep("slides");
  }

  const stage = STAGE[step];
  const back = BACK[step];

  // ---- Splash: full-bleed brand moment ----
  if (step === "splash") {
    // Portal to <body>: a fixed element inside the transformed page wrapper
    // would be positioned against that wrapper instead of the viewport.
    return createPortal(
      <div className="fixed inset-0 z-40 overflow-y-auto bg-brand text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 animate-drift" />
        <div className="pointer-events-none absolute -left-32 bottom-20 h-96 w-96 rounded-full bg-white/5 animate-drift" style={{ animationDelay: "-4s" }} />
        <div className="relative mx-auto flex min-h-full max-w-lg flex-col px-6 pt-16 pb-10">
          <div className="flex-1 flex flex-col justify-center gap-8">
            <span className="grid h-20 w-20 place-items-center rounded-3xl bg-white text-brand shadow-card animate-pop">
              <WaveMark className="h-10 w-10" />
            </span>
            <div className="space-y-4 stagger">
              <h1 className="text-5xl font-bold leading-[1.1]">साफ़ आवाज़</h1>
              <p className="text-2xl font-semibold leading-snug">
                Speak. Be understood.<br />
                <span className="text-white/80">बोलिए। समझे जाइए।</span>
              </p>
              <p className="text-lg text-white/80 max-w-sm leading-relaxed">
                Clear phone calls for people whose speech is hard to understand.
              </p>
            </div>
          </div>
          <div className="space-y-3 pt-10 animate-fadeInUp" style={{ animationDelay: "0.55s" }}>
            <button
              className="btn w-full bg-white text-brandDark text-xl shadow-card hover:bg-white/90"
              onClick={() => {
                speak("Saaf Awaaz", "en");
                setStep("lang");
              }}
            >
              Get started · शुरू करें <Icon name="arrowRight" className="h-6 w-6" />
            </button>
            <button
              className="block w-full rounded-xl py-2 text-center text-base font-semibold text-white underline underline-offset-4 decoration-white/50 hover:decoration-white focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
              onClick={() => setScreen("listener")}
            >
              Join a call with a code · कोड से जुड़िए
            </button>
            <p className="text-center text-sm text-white/70">Works best in Chrome · Free to use</p>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  return (
    <div className="space-y-6 pb-4">
      {/* Top bar: back + progress */}
      <div className="flex items-center gap-3">
        {back ? (
          <button
            onClick={() => (step === "slides" && slide > 0 ? setSlide(slide - 1) : setStep(back))}
            aria-label={t("back")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-surface hover:border-brand/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          >
            <Icon name="arrowLeft" className="h-5 w-5" />
          </button>
        ) : (
          <span className="h-11 w-11 shrink-0" />
        )}
        {stage ? <Progress active={stage} t={t} /> : <div className="flex-1" />}
      </div>

      {/* ---- Language ---- */}
      {step === "lang" && (
        <div className="space-y-6 animate-fadeInUp">
          <div>
            <h1 className="text-3xl font-bold leading-tight">{tr(lang, "chooseLang")}</h1>
            <p className="text-muted text-base mt-2">{tr(lang, "chooseLangSub")}</p>
          </div>
          <div className="grid gap-3 stagger">
            {([
              ["hi", "अ", "hintHi"],
              ["en", "A", "hintEn"],
              ["both", "अA", "hintBoth"],
            ] as [Lang, string, Key][]).map(([l, glyph, hint]) => {
              const on = picked && lang === l;
              return (
                <button
                  key={l}
                  onClick={() => chooseLang(l)}
                  aria-pressed={on}
                  className={`flex items-center gap-4 rounded-3xl border-2 bg-surface p-4 text-left shadow-soft transition active:scale-[0.98] hover:border-brand/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 ${
                    on ? "border-brand" : "border-line"
                  }`}
                >
                  <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-brand/10 text-2xl font-bold text-brandText">
                    {glyph}
                  </span>
                  <span className="flex-1">
                    <span className="block text-2xl font-bold">{LANG_NAMES[l]}</span>
                    <span className="sub">{tr(l, hint)}</span>
                  </span>
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-full border-2 transition-all duration-200 ${
                      on ? "border-brand bg-brand text-white scale-110" : "border-line text-transparent"
                    }`}
                  >
                    <Icon name="check" className="h-4 w-4" stroke={3} />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="border-t border-line pt-5">
            <VoiceButton
              lang={lang}
              label={tr(lang, "orSayLang")}
              onResult={(txt) => {
                const l = parseLang(txt);
                if (l) chooseLang(l);
              }}
            />
          </div>
        </div>
      )}

      {/* ---- How it works: 3 slides in the chosen language ---- */}
      {step === "slides" && (
        <Slides
          lang={lang}
          index={slide}
          onIndex={setSlide}
          onDone={() => setStep("name")}
        />
      )}

      {/* ---- Name ---- */}
      {step === "name" && (
        <div className="space-y-6 animate-fadeInUp">
          <div>
            <h1 className="text-3xl font-bold leading-tight">{t("askName")}</h1>
            <p className="text-muted text-base mt-2">{t("askNameSub")}</p>
          </div>
          <div className="card px-5 py-7">
            <VoiceButton
              lang={lang}
              label={t("sayName")}
              onResult={(txt) => {
                setName(extractName(txt));
                setStep("confirmName");
              }}
            />
          </div>
        </div>
      )}

      {step === "confirmName" && (
        <div className="space-y-6 animate-fadeInUp">
          <div className="card px-5 py-9 text-center space-y-2">
            <p className="eyebrow">{t("yourName")}</p>
            <div className="text-5xl font-bold text-brandText break-words">{name || "—"}</div>
            <p className="sub pt-2">{t("isThisRight")}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-good text-xl" onClick={() => setStep("train")}>
              <Icon name="check" className="h-6 w-6" stroke={2.8} /> {t("yes")}
            </button>
            <button className="btn-ghost text-xl" onClick={() => setStep("name")}>
              <Icon name="x" className="h-6 w-6" /> {t("no")}
            </button>
          </div>
          <VoiceButton
            lang={lang}
            label={t("sayYesNo")}
            onResult={(txt) => {
              if (isYes(txt)) setStep("train");
              else if (isNo(txt)) setStep("name");
            }}
          />
        </div>
      )}

      {step === "train" && <Voice onDone={() => setStep("ready")} />}

      {/* ---- Ready ---- */}
      {step === "ready" && (
        <div className="space-y-7 pt-6 text-center stagger">
          <div className="relative mx-auto h-24 w-24">
            <span className="orb-ring !border-good" />
            <span className="orb-ring !border-good" style={{ animationDelay: "0.9s" }} />
            <div className="relative grid h-24 w-24 place-items-center rounded-full bg-good text-white shadow-card animate-pop">
              <Icon name="check" className="h-12 w-12" stroke={2.8} />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-bold leading-tight">{t("readyTitle", { name: name || "" })}</h1>
            <p className="text-muted text-base max-w-sm mx-auto">{t("readySub")}</p>
          </div>
          <dl className="card divide-y divide-line text-left">
            {([
              [t("readyLang"), LANG_NAMES[lang]],
              [t("readyVoice"), myVoiceId() ? t("readyVoiceClone") : t("readyVoiceStd")],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between px-5 py-3.5">
                <dt className="text-muted">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <button className="btn-primary w-full text-xl" onClick={finish}>
            {t("startUsing")} <Icon name="arrowRight" className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  );
}

function Progress({ active, t }: { active: number; t: (k: Key, v?: Record<string, string | number>) => string }) {
  const labels: Key[] = ["stepLang", "stepName", "stepPractice"];
  return (
    <div className="flex-1 space-y-1.5" aria-label={t("stepOf", { n: active })}>
      <div className="flex gap-1.5">
        {labels.map((l, i) => (
          <div key={l} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i + 1 <= active ? "bg-brand" : "bg-line"}`} />
        ))}
      </div>
      <p className="eyebrow">{t("stepOf", { n: active })} · {t(labels[active - 1])}</p>
    </div>
  );
}

// ---- Intro slides ----------------------------------------------------------

function SlideArt({ i }: { i: number }) {
  // Three simple illustrations: messy voice → clean wave → listener.
  return (
    <svg viewBox="0 0 240 160" className="mx-auto h-44 w-full max-w-xs" aria-hidden>
      <circle cx="120" cy="80" r="68" fill="#0e6b5c" opacity="0.08" className="animate-breathe" style={{ transformBox: "fill-box", transformOrigin: "center", boxShadow: "none" }} />
      <circle cx="120" cy="80" r="46" fill="#0e6b5c" opacity="0.1" />
      {i === 0 && (
        <>
          <rect x="106" y="44" width="28" height="48" rx="14" fill="#0e6b5c" />
          <path d="M94 80a26 26 0 0 0 52 0M120 106v14M108 122h24" stroke="#0e6b5c" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M18 70c8-22 12 22 20 0s10 18 16-4 8 12 14-2" stroke="#e8761e" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M186 70c8-22 12 22 20 0s10 18 16-4" stroke="#e8761e" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.5" />
        </>
      )}
      {i === 1 && (
        <>
          <path d="M20 80c8-26 12 26 20 0s10 20 16-6" stroke="#e8761e" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
          <circle cx="120" cy="80" r="26" fill="#0e6b5c" />
          <path d="M120 64l3.2 9.8L133 77l-9.8 3.2L120 90l-3.2-9.8L107 77l9.8-3.2L120 64Z" fill="#fff" />
          <g stroke="#13917d" strokeWidth="6" strokeLinecap="round">
            <path className="bar" d="M170 66v28" /><path className="bar" style={{ animationDelay: "0.15s" }} d="M184 56v48" /><path className="bar" style={{ animationDelay: "0.3s" }} d="M198 62v36" /><path className="bar" style={{ animationDelay: "0.45s" }} d="M212 70v20" />
          </g>
        </>
      )}
      {i === 2 && (
        <>
          <rect x="92" y="34" width="56" height="92" rx="12" fill="#fff" stroke="#0e6b5c" strokeWidth="5" />
          <g stroke="#13917d" strokeWidth="5" strokeLinecap="round">
            <path className="bar" d="M106 68v24" /><path className="bar" style={{ animationDelay: "0.15s" }} d="M114 58v44" /><path className="bar" style={{ animationDelay: "0.3s" }} d="M122 64v32" /><path className="bar" style={{ animationDelay: "0.45s" }} d="M130 70v20" />
          </g>
          <path d="M160 62a28 28 0 0 1 0 40M172 52a44 44 0 0 1 0 60" stroke="#0e6b5c" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M80 62a28 28 0 0 0 0 40M68 52a44 44 0 0 0 0 60" stroke="#0e6b5c" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.4" />
        </>
      )}
    </svg>
  );
}

function Slides({
  lang, index, onIndex, onDone,
}: {
  lang: Lang; index: number; onIndex: (i: number) => void; onDone: () => void;
}) {
  const titles: Key[] = ["s1Title", "s2Title", "s3Title"];
  const bodies: Key[] = ["s1Body", "s2Body", "s3Body"];
  const last = index === 2;
  const prev = useRef(index);
  const dir = index >= prev.current ? "animate-slideInRight" : "animate-slideInLeft";
  useEffect(() => {
    prev.current = index;
  }, [index]);
  return (
    <div className="flex flex-col gap-8 animate-fadeInUp min-h-[calc(100dvh-10rem)]">
      <div key={index} className={`flex-1 flex flex-col justify-center gap-7 text-center ${dir}`}>
        <SlideArt i={index} />
        <div className="space-y-3 px-2">
          <h1 className="text-3xl font-bold leading-tight">{tr(lang, titles[index])}</h1>
          <p className="text-lg text-muted leading-relaxed">{tr(lang, bodies[index])}</p>
        </div>
      </div>

      <div className="space-y-5">
        <div className="flex justify-center gap-2" role="tablist">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              onClick={() => onIndex(i)}
              aria-label={`${i + 1} / 3`}
              aria-selected={i === index}
              className={`h-2.5 rounded-full transition-all ${i === index ? "w-8 bg-brand" : "w-2.5 bg-line"}`}
            />
          ))}
        </div>
        <div className="grid grid-cols-[auto_1fr] gap-3">
          <button className="btn-ghost px-6" onClick={onDone} style={{ visibility: last ? "hidden" : "visible" }}>
            {tr(lang, "skip")}
          </button>
          <button className="btn-primary text-xl" onClick={() => (last ? onDone() : onIndex(index + 1))}>
            {last ? tr(lang, "continue") : tr(lang, "next")} <Icon name="arrowRight" className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
