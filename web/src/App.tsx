import { useStore } from "./store";
import { ModeBadge, Logo, ThemeToggle, TabBar } from "./components/Shared";
import { Setup } from "./screens/Setup";
import { Home } from "./screens/Home";
import { Call } from "./screens/Call";
import { Settings } from "./screens/Settings";
import { History } from "./screens/History";
import { Share } from "./screens/Share";
import { Phone } from "./screens/Phone";
import { Voice } from "./screens/Voice";
import { Listener } from "./screens/Listener";

export function App() {
  const { screen, status, setScreen, profile } = useStore();
  const inCall = screen === "call" || screen === "listener";
  const inSetup = screen === "setup";
  const showTabs = !inCall && !inSetup && screen !== "share" && screen !== "phone" && screen !== "voice" && !!profile;

  return (
    <div className="min-h-full flex flex-col max-w-lg mx-auto">
      {/* The call screen is full-bleed and has its own top bar. */}
      {!inCall && !inSetup && (
        <header className="sticky top-0 z-20 bg-paper/90 backdrop-blur border-b border-line/70">
          <div className="flex items-center justify-between px-4 py-3">
            <Logo onClick={() => showTabs && setScreen("home")} disabled={!showTabs} />
            <div className="flex items-center gap-2">
              <ModeBadge status={status} />
              <ThemeToggle />
            </div>
          </div>
        </header>
      )}

      <main className={`flex-1 px-4 ${inCall ? "py-3" : "py-5"} ${showTabs ? "pb-32" : "pb-10"}`}>
        <div key={screen} className="animate-fadeInUp">
          {screen === "setup" && <Setup />}
          {screen === "home" && <Home />}
          {screen === "call" && <Call />}
          {screen === "settings" && <Settings />}
          {screen === "history" && <History />}
          {screen === "share" && <Share />}
          {screen === "phone" && <Phone />}
          {screen === "voice" && <Voice />}
          {screen === "listener" && <Listener />}
        </div>
      </main>

      {showTabs && (
        <TabBar
          active={screen === "history" || screen === "settings" ? screen : "home"}
          onGo={(s) => setScreen(s)}
        />
      )}
    </div>
  );
}
