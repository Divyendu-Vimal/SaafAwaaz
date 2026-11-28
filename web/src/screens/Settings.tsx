import { useStore } from "../store";
import { Title, Notice } from "../components/Shared";
import { clearProfile } from "../lib/storage";

export function Settings() {
  const { status, profile, setScreen } = useStore();

  return (
    <div className="space-y-5">
      <Title hi="Settings" en="App settings and status" />

      <div className="rounded-2xl bg-white border-2 border-slate-200 p-4 space-y-2">
        <div className="text-lg font-semibold">Mode</div>
        <div className="text-lg">
          {status.mode === "enhanced" ? "✨ Enhanced mode (AI keys active)" : "🆓 Free mode (browser only)"}
        </div>
        <ul className="space-y-1 text-base">
          <li>
            OpenAI: {status.openai ? <span className="text-good font-semibold">key set ✓</span> : <span className="text-warn font-semibold">OpenAI key not set</span>}
          </li>
          <li>
            ElevenLabs: {status.elevenlabs ? <span className="text-good font-semibold">key set ✓</span> : <span className="text-warn font-semibold">ElevenLabs key not set</span>}
          </li>
        </ul>
        {status.mode === "free" && (
          <Notice kind="info">
            Free mode mein sab kaam karta hai. Behtar transcription, AI cleanup aur apni cloned
            awaaz ke liye keys jodein (neeche dekhein).
          </Notice>
        )}
      </div>

      <div className="rounded-2xl bg-white border-2 border-slate-200 p-4 space-y-2">
        <div className="text-lg font-semibold">Profile</div>
        <div className="text-base">Naam: <b>{profile?.name}</b></div>
        <div className="text-base">
          Bhasha: <b>{profile?.lang === "hi" ? "Hindi" : profile?.lang === "en" ? "English" : "Dono"}</b>
        </div>
        <div className="text-base">Seekhe gaye phrases: <b>{profile?.phrases.length ?? 0}</b></div>
        <div className="text-base">
          Cloned voice: {profile?.voiceId ? <b className="text-good">ready ✓</b> : "nahi (Free mode)"}
        </div>
        <button
          className="btn-ghost w-full mt-2"
          onClick={() => {
            clearProfile();
            location.reload();
          }}
        >
          Profile dobara banayein / Redo setup
        </button>
      </div>

      <div className="rounded-2xl bg-white border-2 border-slate-200 p-4 space-y-2">
        <div className="text-lg font-semibold">Keys kaise jodein? / How to add keys</div>
        <ol className="list-decimal pl-5 text-base space-y-1">
          <li>Repo root mein <code>.env</code> banayein (<code>.env.example</code> copy karke).</li>
          <li><code>OPENAI_API_KEY</code> aur/ya <code>ELEVENLABS_API_KEY</code> bharein.</li>
          <li><code>docker compose up --build</code> dobara chalayein.</li>
        </ol>
        <p className="sub">Keys sirf server par rehti hain — browser mein kabhi nahi bheji jaati.</p>
      </div>

      <button className="btn-primary w-full" onClick={() => setScreen("home")}>
        ← Home
      </button>
    </div>
  );
}
