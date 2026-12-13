import { useState } from "react";
import { useStore } from "../store";
import { VoiceButton } from "../components/VoiceButton";
import { Notice, Icon, ContactAvatar } from "../components/Shared";
import { speak } from "../lib/speech";
import { parseCallCommand, matchContacts } from "../lib/cleanup";
import { loadHistory } from "../lib/storage";
import type { Contact } from "../lib/types";

export function Home() {
  const { profile, contacts, startCall, setScreen, status, t, cname } = useStore();
  const hr = new Date().getHours();
  const greet = t(hr < 12 ? "greetMorning" : hr < 17 ? "greetAfternoon" : "greetEvening");
  const [prompt, setPrompt] = useState<string | null>(null);
  const [choices, setChoices] = useState<Contact[]>([]);
  const last = loadHistory()[0];

  function handleCommand(raw: string) {
    const target = parseCallCommand(raw);
    const ranked = matchContacts(target, contacts);
    const top = ranked[0];
    const second = ranked[1];

    if (top && top.score >= 0.8 && (!second || top.score - second.score > 0.15)) {
      startCall(top.contact);
      return;
    }
    if (top && second && top.score >= 0.4) {
      setChoices([top.contact, second.contact]);
      const q = t("askWhichTwo", { a: cname(top.contact), b: cname(second.contact) });
      setPrompt(q);
      speak(q, profile!.lang);
      return;
    }
    setChoices(contacts);
    setPrompt(t("askWhoSpoken"));
    speak(t("askWhoSpoken"), profile!.lang);
  }

  return (
    <div className="space-y-7 stagger">
      {/* Greeting */}
      <div>
        <p className="eyebrow">{greet}</p>
        <h1 className="text-3xl font-bold leading-tight mt-1">{profile?.name || ""}</h1>
        <p className="text-muted text-base mt-1">{t("homeSub")}</p>
      </div>

      {/* Hero: say who to call */}
      <section className="card px-5 py-7">
        <VoiceButton lang={profile!.lang} label={t("askWho")} onResult={handleCommand} />
        <p className="sub text-center mt-3">
          {t("exampleLabel")}: <span className="font-semibold text-ink">{t("exampleCmd")}</span>
        </p>
      </section>

      {prompt && (
        <Notice kind="info">
          <div className="font-semibold mb-3">{prompt}</div>
          <div className="grid grid-cols-2 gap-3">
            {choices.map((c) => (
              <button key={c.id} className="btn-primary" onClick={() => startCall(c)}>
                <Icon name="phone" className="h-5 w-5" /> {cname(c)}
              </button>
            ))}
          </div>
        </Notice>
      )}

      {/* Call another device with a code (listener needs no app) */}
      <section className="card p-5 space-y-3">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accentText">
            <Icon name="headset" className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold">{t("demoCall")}</h2>
            <p className="sub mt-0.5">{t("demoCallSub")}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button className="btn-primary !py-3" onClick={() => setScreen("phone")}>
            <Icon name="phone" className="h-5 w-5" /> {t("phoneTitle")}
          </button>
          <button className="btn-ghost !py-3" onClick={() => setScreen("share")}>
            <Icon name="phone" className="h-5 w-5" /> {t("startCodeCall")}
          </button>
          <button className="btn-ghost !py-3" onClick={() => setScreen("listener")}>
            {t("joinCall")}
          </button>
        </div>
      </section>

      <button className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-brand/50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30" onClick={() => setScreen("voice")}>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brandText">
          <Icon name="mic" className="h-6 w-6" />
        </span>
        <span>
          <span className="block text-xl font-bold">{t("vTitle")}</span>
          <span className="sub">{t("vCardSub")}</span>
        </span>
      </button>

      {/* Contacts */}
      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-xl font-bold">{t("contacts")}</h2>
          <span className="sub">{t("tapToCall")}</span>
        </div>
        <ul className="card divide-y divide-line overflow-hidden">
          {contacts.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => startCall(c)}
                className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition active:scale-[0.99] hover:bg-surface2 focus:outline-none focus-visible:bg-surface2 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand/30"
              >
                <ContactAvatar id={c.id} name={cname(c)} />
                <span className="flex-1 text-xl font-semibold">{cname(c)}</span>
                <span className="grid h-12 w-12 place-items-center rounded-full bg-good text-white shadow-soft">
                  <Icon name="phone" className="h-5 w-5" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* Last call */}
      {last && (
        <button
          onClick={() => setScreen("history")}
          className="card w-full p-4 text-left transition hover:border-brand/50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
        >
          <p className="eyebrow mb-1">{t("lastCall")} · {cname(contacts.find((c) => c.name === last.contactName) || { id: "", name: last.contactName, emoji: "" })}</p>
          <p className="text-base leading-snug line-clamp-2">{last.summary}</p>
        </button>
      )}

      {status.mode === "free" && (
        <p className="sub text-center px-4">
          {t("freeNote")}
        </p>
      )}
    </div>
  );
}
