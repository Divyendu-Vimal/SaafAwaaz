import { useStore } from "../store";
import { Title, Icon } from "../components/Shared";
import { clearProfile } from "../lib/storage";
import { LANG_NAMES } from "../lib/i18n";
import type { Lang } from "../lib/types";
import type { Key } from "../lib/i18n";
import { type Mode, type Pause, type Voice } from "../lib/prefs";
import { myVoiceId } from "../lib/myVoice";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3 border-b border-line last:border-0">
      <span className="text-base text-muted">{label}</span>
      <span className="text-base font-semibold text-right">{children}</span>
    </div>
  );
}

const On = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 text-goodText"><Icon name="check" className="h-4 w-4" stroke={2.6} />{children}</span>
);

export function Settings() {
  const { status, profile, setProfile, lang, setUiLang, t, prefs, setPrefs, setScreen } = useStore();
  const hasVoice = !!myVoiceId();

  function changeLang(l: Lang) {
    if (!profile || l === lang) return;
    setUiLang(l);
    setProfile({ ...profile, lang: l });
  }

  return (
    <div className="space-y-6 stagger">
      <Title hi={t("settingsTitle")} en={t("settingsSub")} />

      {/* How a call behaves */}
      <section className="card px-5 py-5 space-y-5">
        <Choice
          label={t("voiceLabel")}
          value={hasVoice ? prefs.voice : "ai"}
          onChange={(v) => setPrefs({ voice: v as Voice })}
          options={[
            { v: "ai", title: t("voiceAi"), hint: t("voiceAiHint") },
            { v: "mine", title: t("voiceMine"), hint: t("voiceMineHint"), disabled: !hasVoice || !status.fish, note: t("vNotYet") },
          ]}
        />
        <button className="btn-ghost w-full" onClick={() => setScreen("voice")}>
          <Icon name="mic" className="h-5 w-5" /> {t("vTitle")}
        </button>
        <Choice
          label={t("modeLabel")}
          value={prefs.mode}
          onChange={(v) => setPrefs({ mode: v as Mode })}
          options={[
            { v: "live", title: t("modeLive"), hint: t("modeLiveHint") },
            { v: "careful", title: t("modeCareful"), hint: t("modeCarefulHint") },
          ]}
        />
        <div className="space-y-2">
          <h2 className="eyebrow">{t("previewLabel")}</h2>
          <button
            role="switch"
            aria-checked={prefs.review}
            onClick={() => setPrefs({ review: !prefs.review })}
            className="flex w-full items-center gap-4 rounded-2xl border-2 border-line bg-surface p-3.5 text-left transition hover:border-brand/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          >
            <span className="flex-1 sub">{t("previewHint")}</span>
            <span className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${prefs.review ? "bg-brand" : "bg-line"}`}>
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${prefs.review ? "left-7" : "left-1"}`} />
            </span>
          </button>
        </div>
        <div className="space-y-2">
          <h2 className="eyebrow">{t("pauseLabel")}</h2>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t("pauseLabel")}>
            {([
              ["quick", "pQuick"],
              ["normal", "pNormal"],
              ["patient", "pPatient"],
              ["manual", "pManual"],
            ] as [Pause, Key][]).map(([v, k]) => (
              <button
                key={v}
                role="radio"
                aria-checked={prefs.pause === v}
                onClick={() => setPrefs({ pause: v })}
                className={`rounded-2xl border-2 px-1 py-2.5 text-sm font-semibold leading-tight transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 ${
                  prefs.pause === v ? "border-brand bg-brand text-white" : "border-line bg-surface hover:border-brand/60"
                }`}
              >
                {t(k)}
              </button>
            ))}
          </div>
          <p className="sub">{t("pauseHint")}</p>
        </div>
      </section>

      <section className="card px-5 py-4 space-y-3">
        <h2 className="eyebrow">{t("changeLang")}</h2>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("language")}>
          {(["hi", "en", "both"] as Lang[]).map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={l === lang}
              onClick={() => changeLang(l)}
              className={`rounded-2xl border-2 py-3 text-lg font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 ${
                l === lang ? "border-brand bg-brand text-white" : "border-line bg-surface hover:border-brand/60"
              }`}
            >
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
      </section>

      <section className="card px-5 py-2">
        <h2 className="eyebrow pt-4">{t("profile")}</h2>
        <Row label={t("name")}>{profile?.name}</Row>
        <Row label={t("language")}>{LANG_NAMES[lang]}</Row>
        <Row label={t("learned")}>{profile?.phrases.length ?? 0}</Row>
        <Row label={t("clonedVoice")}>{profile?.voiceId || hasVoice ? <On>{t("ready")}</On> : <span className="text-muted">{t("notSet")}</span>}</Row>
        <div className="py-4">
          <button
            className="btn-ghost w-full"
            onClick={() => {
              clearProfile();
              location.reload();
            }}
          >
            <Icon name="refresh" className="h-5 w-5" /> {t("redo")}
          </button>
        </div>
      </section>

      <section className="card px-5 py-2">
        <div className="flex items-center justify-between pt-4">
          <h2 className="eyebrow">{t("mode")}</h2>
          <span className={`chip ${status.mode === "enhanced" ? "bg-good/15 text-goodText" : "bg-surface2 text-muted"}`}>
            {status.mode === "enhanced" ? t("modeEnh") : t("modeFree")}
          </span>
        </div>
        <Row label={t("keyCleanup")}>{status.llm ? <On>{(status.cleaners || []).map((c) => (c === "groq" ? "Groq" : "Gemini")).join(" → ")}</On> : <span className="text-muted">{t("keyNotSet")}</span>}</Row>
        <Row label={t("keyEleven")}>{status.elevenlabs ? <On>{t("keySet")}</On> : <span className="text-muted">{t("keyNotSet")}</span>}</Row>
        {status.mode === "free" && <p className="sub py-4 leading-relaxed">{t("freeExplain")}</p>}
      </section>
    </div>
  );
}

function Choice({
  label, value, onChange, options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { v: string; title: string; hint: string; disabled?: boolean; note?: string }[];
}) {
  return (
    <div className="space-y-2">
      <h2 className="eyebrow">{label}</h2>
      <div className="grid gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const on = value === o.v;
          return (
            <button
              key={o.v}
              role="radio"
              aria-checked={on}
              disabled={o.disabled}
              onClick={() => onChange(o.v)}
              className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 disabled:opacity-50 ${
                on ? "border-brand bg-brand/5" : "border-line bg-surface hover:border-brand/60"
              }`}
            >
              <span
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${
                  on ? "border-brand bg-brand text-white" : "border-line text-transparent"
                }`}
              >
                <Icon name="check" className="h-3.5 w-3.5" stroke={3} />
              </span>
              <span className="flex-1">
                <span className="block text-lg font-semibold">
                  {o.title}
                  {o.disabled && o.note && <span className="ml-2 chip bg-surface2 text-muted">{o.note}</span>}
                </span>
                <span className="sub">{o.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
