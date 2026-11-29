import { useStore } from "../store";
import { Title, Notice } from "../components/Shared";
import { clearProfile } from "../lib/storage";

export function Settings() {
  const { status, profile, setScreen } = useStore();

  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-base text-muted">{label}</span>
      <span className="text-base font-semibold text-right">{children}</span>
    </div>
  );

  return (
    <div className="space-y-5">
      <Title hi="Settings" en="App settings and status" />

      {/* Mode */}
      <div className="card p-5 space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-lg font-bold">Mode</div>
          <span className={`chip ${status.mode === "enhanced" ? "bg-good/15 text-goodText" : "bg-brand/10 text-brandText"}`}>
            {status.mode === "enhanced" ? "✨ Enhanced" : "🆓 Free"}
          </span>
        </div>
        <Row label="OpenAI">
          {status.openai ? <span className="text-goodText">key set ✓</span> : <span className="text-warnText">not set</span>}
        </Row>
        <Row label="ElevenLabs">
          {status.elevenlabs ? <span className="text-goodText">key set ✓</span> : <span className="text-warnText">not set</span>}
        </Row>
        {status.mode === "free" && (
          <Notice kind="info">
            Free mode mein sab kaam karta hai. Behtar transcription, AI cleanup aur apni cloned
            awaaz ke liye keys jodein (neeche dekhein).
          </Notice>
        )}
      </div>

      {/* Profile */}
      <div className="card p-5 space-y-1">
        <div className="text-lg font-bold mb-1">Profile</div>
        <Row label="Naam">{profile?.name}</Row>
        <Row label="Bhasha">
          {profile?.lang === "hi" ? "Hindi" : profile?.lang === "en" ? "English" : "Dono"}
        </Row>
        <Row label="Seekhe phrases">{profile?.phrases.length ?? 0}</Row>
        <Row label="Cloned voice">
          {profile?.voiceId ? <span className="text-goodText">ready ✓</span> : "nahi (Free)"}
        </Row>
        <button
          className="btn-ghost w-full mt-3"
          onClick={() => {
            clearProfile();
            location.reload();
          }}
        >
          🔄 Profile dobara banayein / Redo setup
        </button>
      </div>

      {/* How to add keys */}
      <div className="card p-5 space-y-2">
        <div className="text-lg font-bold">Keys kaise jodein? / How to add keys</div>
        <ol className="list-decimal pl-5 text-base space-y-1.5">
          <li>Repo root mein <code className="rounded bg-surface2 px-1.5 py-0.5 text-sm">.env</code> banayein (<code className="rounded bg-surface2 px-1.5 py-0.5 text-sm">.env.example</code> copy karke).</li>
          <li><code className="rounded bg-surface2 px-1.5 py-0.5 text-sm">OPENAI_API_KEY</code> aur/ya <code className="rounded bg-surface2 px-1.5 py-0.5 text-sm">ELEVENLABS_API_KEY</code> bharein.</li>
          <li><code className="rounded bg-surface2 px-1.5 py-0.5 text-sm">docker compose up --build</code> dobara chalayein.</li>
        </ol>
        <p className="sub">🔒 Keys sirf server par rehti hain — browser mein kabhi nahi bheji jaati.</p>
      </div>

      <button className="btn-primary w-full" onClick={() => setScreen("home")}>
        ← Home
      </button>
    </div>
  );
}
