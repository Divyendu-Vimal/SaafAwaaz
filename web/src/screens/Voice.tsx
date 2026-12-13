import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { Icon, Notice } from "../components/Shared";
import { getMic, record, stopStream, type Recorder } from "../lib/audio";
import { createVoice, deleteVoice, loadClips, myVoiceId, saveClip, toWav, type Clip } from "../lib/myVoice";
import { playBlob, sayHere } from "../lib/voice";
import { voiceSentences } from "../lib/sentences";

const NEED_CLIPS = 3; // all three sentences
const NEED_SECONDS = 15;

// Record three sentences and turn them into "My voice". Used on its own screen
// and as the last step of onboarding (then onDone is given).
export function Voice({ onDone }: { onDone?: () => void }) {
  const store = useStore();
  const { status, lang, t, setScreen, setPrefs } = store;
  // During onboarding there is no saved profile yet.
  const profile = store.profile || { name: "", lang, phrases: [] };
  const sentences = voiceSentences(lang);
  const [clips, setClips] = useState<Record<number, Clip>>({});
  const [recording, setRecording] = useState<number | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"create" | "delete" | "preview" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceId, setVoiceId] = useState(myVoiceId());
  const live = useRef<{ rec: Recorder; stream: MediaStream } | null>(null);

  useEffect(() => {
    void loadClips().then((list) => setClips(Object.fromEntries(list.map((c) => [c.index, c]))));
    return () => {
      if (live.current) stopStream(live.current.stream);
    };
  }, []);

  // A clip only counts if it matches the sentence shown (language may change).
  const good = Object.values(clips).filter((c) => sentences[c.index] === c.text);
  const seconds = Math.round(good.reduce((n, c) => n + c.seconds, 0));
  const ready = good.length >= NEED_CLIPS && seconds >= NEED_SECONDS;

  async function toggle(index: number) {
    setError(null);
    try {
      if (live.current) {
        const { rec, stream } = live.current;
        live.current = null;
        const raw = await rec.stop();
        stopStream(stream);
        setRecording(null);
        const clip = { index, text: sentences[index], ...(await toWav(raw)) };
        if (clip.seconds < 1) return setError(t("vTooShort"));
        await saveClip(clip);
        setClips((c) => ({ ...c, [index]: clip }));
      } else {
        const stream = await getMic();
        live.current = { rec: record(stream), stream };
        setRecording(index);
      }
    } catch {
      setRecording(null);
      setError(t("vMicError"));
    }
  }

  async function create() {
    setBusy("create");
    setError(null);
    try {
      await createVoice(good);
      setVoiceId(myVoiceId());
      setPrefs({ voice: "mine" });
    } catch (e: any) {
      setError(e.message);
    }
    setBusy(null);
  }

  async function remove() {
    setBusy("delete");
    setError(null);
    try {
      await deleteVoice();
      setVoiceId("");
      setClips({});
      setPrefs({ voice: "ai" });
    } catch {
      setError(t("vDeleteError"));
    }
    setBusy(null);
  }

  async function preview() {
    setBusy("preview");
    setPrefs({ voice: "mine" });
    await sayHere(t("vPreviewLine"), lang, profile, status);
    setBusy(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        {!onDone && (
          <button
            onClick={() => setScreen("home")}
            aria-label={t("back")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-surface hover:border-brand/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          >
            <Icon name="arrowLeft" className="h-5 w-5" />
          </button>
        )}
        <h1 className="text-2xl font-bold">{t("vTitle")}</h1>
      </div>

      {!status.fish && <Notice kind="bad">{t("vNoKey")}</Notice>}
      <p className="sub">{t("vIntro")}</p>

      {voiceId && (
        <section className="card p-4 space-y-3">
          <p className="text-lg font-semibold text-goodText">{t("vReady")}</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-primary !py-3" onClick={preview} disabled={!!busy}>
              <Icon name="speaker" className="h-5 w-5" /> {t("vHear")}
            </button>
            <button className="btn-ghost !py-3" onClick={remove} disabled={!!busy}>
              <Icon name="x" className="h-5 w-5" /> {t("vDelete")}
            </button>
          </div>
        </section>
      )}

      <ol className="space-y-3">
        {sentences.map((text, i) => {
          const clip = clips[i]?.text === text ? clips[i] : undefined;
          const on = recording === i;
          return (
            <li key={i} className={`card p-4 space-y-3 ${on ? "!border-accent" : ""}`}>
              <p className="text-lg font-semibold leading-snug">
                {i + 1}. {text}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  className={`${on ? "btn-primary" : "btn-ghost"} !py-2 !px-4`}
                  onClick={() => toggle(i)}
                  disabled={!!busy || (recording !== null && !on)}
                >
                  <Icon name={on ? "check" : "mic"} className="h-5 w-5" />
                  {on ? t("vStop") : clip ? t("vAgain") : t("vRecord")}
                </button>
                <button className="btn-ghost !py-2 !px-4" onClick={() => void sayAsGuide(text)} disabled={recording !== null || !!busy}>
                  {t("vListenFirst")}
                </button>
                {clip && (
                  <button className="btn-ghost !py-2 !px-4" onClick={() => void playBlob(clip.blob)} disabled={recording !== null}>
                    <Icon name="speaker" className="h-5 w-5" /> {Math.round(clip.seconds)}s
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <section className="card p-4 space-y-3">
        <p className="text-base font-semibold" role="status">
          {t("vProgress", { n: good.length, s: seconds })}
        </p>
        <label className="flex items-start gap-3 text-base">
          <input type="checkbox" className="mt-1 h-6 w-6 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{t("vConsent")}</span>
        </label>
        <button className="btn-primary w-full" onClick={create} disabled={!ready || !consent || !!busy || !status.fish || recording !== null}>
          {busy === "create" ? t("vCreating") : t("vCreate")}
        </button>
        {!ready && <p className="sub">{t("vNeed", { n: NEED_CLIPS, s: NEED_SECONDS })}</p>}
        {error && <Notice kind="bad">{error}</Notice>}
      </section>

      {onDone && (
        <button className="btn-ghost w-full" onClick={onDone} disabled={!!busy || recording !== null}>
          {voiceId ? t("continue") : t("vSkip")}
        </button>
      )}
    </div>
  );

  // Read-along helper, always in the AI voice.
  function sayAsGuide(text: string) {
    return sayHere(text, lang, profile, status, true);
  }
}
