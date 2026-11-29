import { useState } from "react";
import { useStore } from "../store";
import { VoiceButton } from "../components/VoiceButton";
import { Notice } from "../components/Shared";
import { speak } from "../lib/speech";
import { parseCallCommand, matchContacts } from "../lib/cleanup";
import type { Contact } from "../lib/types";

export function Home() {
  const { profile, contacts, startCall, setScreen, status } = useStore();
  const [prompt, setPrompt] = useState<string | null>(null);
  const [choices, setChoices] = useState<Contact[]>([]);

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
      // Unsure between the top two — ask.
      setChoices([top.contact, second.contact]);
      setPrompt(`${top.contact.name} ya ${second.contact.name}?`);
      speak(`${top.contact.name} ya ${second.contact.name}?`, profile!.lang);
      return;
    }
    // Nothing matched — show everyone.
    setChoices(contacts);
    setPrompt("Kisko call karna hai?");
    speak("Kisko call karna hai?", profile!.lang);
  }

  return (
    <div className="space-y-6">
      {/* Greeting + primary call-to-action */}
      <div className="card p-6 text-center space-y-4">
        <div>
          <div className="text-2xl font-bold text-ink">
            Namaste {profile?.name || ""} 👋
          </div>
          <p className="sub mt-1">Mic dabayein aur boliye — jaise “Clinic ko call karo”.</p>
        </div>
        <VoiceButton
          lang={profile!.lang}
          label="Kisko call karna hai?"
          onResult={handleCommand}
        />
      </div>

      {prompt && (
        <Notice kind="info">
          <div className="font-semibold mb-3">{prompt}</div>
          <div className="grid grid-cols-2 gap-3">
            {choices.map((c) => (
              <button
                key={c.id}
                className="btn-primary text-lg justify-start"
                onClick={() => startCall(c)}
              >
                <span className="text-2xl">{c.emoji}</span> {c.name}
              </button>
            ))}
          </div>
        </Notice>
      )}

      {/* Contacts */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-ink">Contacts</h2>
          <span className="sub">Tap karke call karein</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {contacts.map((c) => (
            <button
              key={c.id}
              className="card p-5 flex flex-col items-center gap-2 transition-all hover:-translate-y-0.5 hover:shadow-glow hover:border-brand/40 active:scale-[0.98] focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
              onClick={() => startCall(c)}
            >
              <span className="grid h-16 w-16 place-items-center rounded-full bg-brand/10 text-4xl">
                {c.emoji}
              </span>
              <span className="text-lg font-semibold">{c.name}</span>
              <span className="chip bg-brand/10 text-brandText">📞 Call</span>
            </button>
          ))}
        </div>
      </div>

      {/* Secondary nav */}
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-ghost" onClick={() => setScreen("history")}>
          🕑 Call history
        </button>
        <button className="btn-ghost" onClick={() => setScreen("settings")}>
          ⚙️ Settings
        </button>
      </div>

      {status.mode === "free" && (
        <div className="card p-4 text-center">
          <p className="sub">
            🆓 <b className="text-ink">Free mode</b> — sab kuch browser mein chalta hai. Behtar
            awaaz ke liye Settings mein keys jodein.
          </p>
        </div>
      )}
    </div>
  );
}
