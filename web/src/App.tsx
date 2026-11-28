import { useStore } from "./store";
import { ModeBadge } from "./components/Shared";
import { Setup } from "./screens/Setup";
import { Home } from "./screens/Home";
import { Call } from "./screens/Call";
import { Settings } from "./screens/Settings";
import { History } from "./screens/History";

export function App() {
  const { screen, status, setScreen, profile } = useStore();

  return (
    <div className="min-h-full flex flex-col max-w-xl mx-auto bg-slate-50">
      <header className="flex items-center justify-between px-4 py-3 bg-brand text-white shadow">
        <button
          className="text-left"
          onClick={() => profile && screen !== "call" && setScreen("home")}
          aria-label="Saaf Awaaz home"
        >
          <div className="text-xl font-bold leading-none">साफ़ आवाज़</div>
          <div className="text-sm opacity-90">Saaf Awaaz</div>
        </button>
        <ModeBadge status={status} />
      </header>

      <main className="flex-1 p-4">
        {screen === "setup" && <Setup />}
        {screen === "home" && <Home />}
        {screen === "call" && <Call />}
        {screen === "settings" && <Settings />}
        {screen === "history" && <History />}
      </main>
    </div>
  );
}
