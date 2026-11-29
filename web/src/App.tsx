import { useStore } from "./store";
import { ModeBadge, WaveMark, ThemeToggle } from "./components/Shared";
import { Setup } from "./screens/Setup";
import { Home } from "./screens/Home";
import { Call } from "./screens/Call";
import { Settings } from "./screens/Settings";
import { History } from "./screens/History";

export function App() {
  const { screen, status, setScreen, profile } = useStore();
  const canGoHome = !!profile && screen !== "call";

  return (
    <div className="min-h-full flex flex-col max-w-xl mx-auto">
      <header className="sticky top-0 z-20 bg-gradient-to-r from-brand to-brand2 text-white shadow-glow">
        <div className="flex items-center justify-between px-4 py-3">
          <button
            className="flex items-center gap-3 text-left rounded-2xl -ml-1 px-1 py-1 transition focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40 disabled:opacity-100"
            onClick={() => canGoHome && setScreen("home")}
            disabled={!canGoHome}
            aria-label="Saaf Awaaz home"
          >
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
              <WaveMark className="h-6 w-6 text-white" />
            </span>
            <span>
              <span className="block text-xl font-bold leading-none">साफ़ आवाज़</span>
              <span className="block text-xs font-medium tracking-wide opacity-85">Saaf Awaaz</span>
            </span>
          </button>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <ModeBadge status={status} />
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 pb-10">
        <div key={screen} className="animate-fadeInUp">
          {screen === "setup" && <Setup />}
          {screen === "home" && <Home />}
          {screen === "call" && <Call />}
          {screen === "settings" && <Settings />}
          {screen === "history" && <History />}
        </div>
      </main>
    </div>
  );
}
