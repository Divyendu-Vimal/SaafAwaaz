import { useState } from "react";
import { useStore } from "../store";
import { VoiceButton } from "../components/VoiceButton";
import { Title, Notice } from "../components/Shared";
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
      <Title
        hi={`Namaste ${profile?.name || ""} 👋`}
        en="Tap the mic and say who to call — e.g. “Clinic ko call karo”."
      />

      <div className="text-center space-y-3">
        <VoiceButton lang={profile!.lang} label="Bolo: kisko call karna hai?" onResult={handleCommand} />
      </div>

      {prompt && (
        <Notice kind="info">
          <div className="font-semibold mb-3">{prompt}</div>
          <div className="grid grid-cols-2 gap-3">
            {choices.map((c) => (
              <button
                key={c.id}
                className="btn-primary text-lg"
                onClick={() => startCall(c)}
              >
                {c.emoji} {c.name}
              </button>
            ))}
          </div>
        </Notice>
      )}

      <div>
        <h2 className="text-lg font-semibold mb-2 text-slate-600">Contacts</h2>
        <div className="grid grid-cols-2 gap-3">
          {contacts.map((c) => (
            <button
              key={c.id}
              className="btn-ghost flex flex-col items-center gap-1 py-6"
              onClick={() => startCall(c)}
            >
              <span className="text-4xl">{c.emoji}</span>
              <span className="text-lg font-semibold">{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-2">
        <button className="btn-ghost" onClick={() => setScreen("history")}>
          🕑 Call history
        </button>
        <button className="btn-ghost" onClick={() => setScreen("settings")}>
          ⚙️ Settings
        </button>
      </div>

      {status.mode === "free" && (
        <p className="sub text-center">
          Free mode: sab kuch browser mein chalta hai. Behtar awaaz ke liye Settings mein keys jodein.
        </p>
      )}
    </div>
  );
}
