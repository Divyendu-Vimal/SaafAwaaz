import { useState } from "react";
import type { AppStatus } from "../lib/types";
import { useStore } from "../store";
import { getTheme, setTheme, type Theme } from "../lib/theme";

// ---------------------------------------------------------------------------
// Icons — one consistent stroke set (24px grid, 2px stroke, round caps).
// ---------------------------------------------------------------------------
const PATHS = {
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" /></>,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />,
  phoneOff: <><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /><path d="M3 3l18 18" /></>,
  home: <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1v-8Z" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  speaker: <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
  keyboard: <><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></>,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  arrowLeft: <path d="M19 12H5m6-6-6 6 6 6" />,
  arrowRight: <path d="M5 12h14m-6-6 6 6-6 6" />,
  headset: <><path d="M4 14v-2a8 8 0 0 1 16 0v2" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />,
  refresh: <><path d="M20 11a8 8 0 0 0-14-4M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14 4M20 20v-4h-4" /></>,
  hospital: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" /></>,
  bank: <path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />,
  package: <><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />,
  shield: <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" />,
  chat: <path d="M4 5h16v11H9l-5 4V5Z" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-6 w-6", stroke = 2 }: { name: IconName; className?: string; stroke?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}

// Contact avatar: a recognisable icon per known contact, initial otherwise.
const CONTACT_ICON: Record<string, IconName> = {
  clinic: "hospital",
  bank: "bank",
  beta: "heart",
  delivery: "package",
};

export function ContactAvatar({ id, name, size = "h-14 w-14" }: { id: string; name: string; size?: string }) {
  const icon = CONTACT_ICON[id];
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-2xl bg-brand/10 text-brandText`}>
      {icon ? <Icon name={icon} className="h-1/2 w-1/2" /> : <span className="text-xl font-bold">{name.charAt(0)}</span>}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Brand
// ---------------------------------------------------------------------------
export function WaveMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <path d="M4 10v4" />
        <path d="M8 7v10" />
        <path d="M12 4v16" />
        <path d="M16 7v10" />
        <path d="M20 10v4" />
      </g>
    </svg>
  );
}

// Welcome illustration: tangled line on the left resolves into a clean wave.
export function HeroMark() {
  return (
    <svg viewBox="0 0 280 110" className="mx-auto h-28 w-full max-w-xs" aria-hidden>
      <path
        d="M6 56c10-30 16 30 26 0s14 26 22-6 12 18 20-2 8 10 14 2"
        fill="none" stroke="rgb(var(--muted))" strokeWidth="3" strokeLinecap="round" opacity="0.55"
      />
      <circle cx="140" cy="55" r="26" fill="#0e6b5c" />
      <g stroke="#fff" strokeWidth="3.4" strokeLinecap="round">
        <path d="M128 49v12" /><path d="M134 43v24" /><path d="M140 38v34" /><path d="M146 43v24" /><path d="M152 49v12" />
      </g>
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M${190 + i * 18} ${55 - (i < 3 ? 14 + i * 4 : 26 - i * 4)}v${2 * (i < 3 ? 14 + i * 4 : 26 - i * 4)}`}
          stroke="#13917d" strokeWidth="5" strokeLinecap="round" fill="none" opacity={1 - i * 0.12}
        />
      ))}
    </svg>
  );
}

export function Logo({ onClick, disabled }: { onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label="Saaf Awaaz home"
      className="flex items-center gap-2.5 rounded-xl text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 disabled:cursor-default"
    >
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white">
        <WaveMark className="h-5 w-5" />
      </span>
      <span className="leading-none">
        <span className="block text-xl font-bold text-ink">साफ़ आवाज़</span>
        <span className="block text-xs font-medium tracking-wide text-muted mt-0.5">Saaf Awaaz</span>
      </span>
    </button>
  );
}

export function ThemeToggle() {
  const [theme, setT] = useState<Theme>(() => getTheme());
  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setT(next);
  }
  return (
    <button
      onClick={toggle}
      aria-label={theme === "dark" ? "Light mode" : "Dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-brand/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} className="h-5 w-5" />
    </button>
  );
}

export function ModeBadge({ status }: { status: AppStatus }) {
  const enhanced = status.mode === "enhanced";
  return (
    <span
      className={`chip border ${enhanced ? "border-good/40 bg-good/10 text-goodText" : "border-line bg-surface text-muted"}`}
      title={enhanced ? "AI keys set" : "Runs fully in the browser"}
    >
      <span className={`h-2 w-2 rounded-full ${enhanced ? "bg-good" : "bg-muted/60"}`} />
      {enhanced ? "Enhanced" : "Free"}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Mic orb — the one primary control. Teal at rest, saffron + ripples when live.
// ---------------------------------------------------------------------------
export function MicOrb({
  live,
  busy,
  onClick,
  size = "h-28 w-28",
  label,
  disabled,
}: {
  live?: boolean;
  busy?: boolean;
  onClick?: () => void;
  size?: string;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || busy}
      aria-label={label}
      aria-pressed={!!live}
      className={`orb ${size} ${live ? "orb-live" : ""} disabled:opacity-60`}
    >
      {live && (
        <>
          <span className="orb-ring" />
          <span className="orb-ring" style={{ animationDelay: "0.9s" }} />
        </>
      )}
      {busy ? (
        <span className="h-9 w-9 rounded-full border-4 border-white/40 border-t-white animate-spin" />
      ) : live ? (
        <span className="h-8 w-8 rounded-lg bg-white" />
      ) : (
        <Icon name="mic" className="h-1/2 w-1/2" stroke={1.9} />
      )}
    </button>
  );
}

// Live waveform bars driven by a 0..1 level value.
export function Waveform({ level, active, tone = "brand" }: { level: number; active: boolean; tone?: "brand" | "accent" }) {
  const bars = 21;
  return (
    <div
      className={`flex items-center justify-center gap-1 h-14 transition-opacity ${active ? "opacity-100" : "opacity-50"}`}
      aria-hidden
    >
      {Array.from({ length: bars }).map((_, i) => {
        const center = 1 - Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
        const h = active ? 6 + level * 46 * (0.25 + center * 0.75) : 5 + center * 5;
        return (
          <div
            key={i}
            className={`w-1.5 rounded-full ${active ? (tone === "accent" ? "bg-accent" : "bg-brand") : "bg-line"}`}
            style={{ height: `${h}px`, transition: "height 90ms ease-out" }}
          />
        );
      })}
    </div>
  );
}

// Heading + optional English sub-label (bilingual pattern used everywhere).
export function Title({ hi, en, center }: { hi: string; en?: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : ""}>
      <h1 className="text-2xl font-bold leading-tight text-ink">{hi}</h1>
      {en && <p className="sub mt-1">{en}</p>}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "info" | "warn" | "bad"; children: React.ReactNode }) {
  const map = {
    info: { cls: "bg-brand/10 border-brand/25 text-ink", icon: "sparkle" as IconName, ic: "text-brandText" },
    warn: { cls: "bg-warn/10 border-warn/35 text-ink", icon: "shield" as IconName, ic: "text-warnText" },
    bad: { cls: "bg-bad/10 border-bad/35 text-ink", icon: "x" as IconName, ic: "text-badText" },
  };
  const { cls, icon, ic } = map[kind];
  return (
    <div className={`flex gap-3 rounded-2xl border px-4 py-3.5 text-base animate-fadeInUp ${cls}`} role="status">
      <Icon name={icon} className={`h-5 w-5 mt-0.5 shrink-0 ${ic}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom tab bar (Home / History / Settings)
// ---------------------------------------------------------------------------
export function TabBar({
  active,
  onGo,
}: {
  active: "home" | "history" | "settings";
  onGo: (s: "home" | "history" | "settings") => void;
}) {
  const { t } = useStore();
  const tabs: { id: "home" | "history" | "settings"; label: string; icon: IconName }[] = [
    { id: "home", label: t("tabHome"), icon: "home" },
    { id: "history", label: t("tabHistory"), icon: "clock" },
    { id: "settings", label: t("tabSettings"), icon: "gear" },
  ];
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur safe-bottom pt-2"
      aria-label="Main"
    >
      <div className="mx-auto flex max-w-lg px-3">
        {tabs.map((t) => {
          const on = t.id === active;
          return (
            <button
              key={t.id}
              onClick={() => onGo(t.id)}
              aria-current={on ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 ${
                on ? "text-brandText" : "text-muted hover:text-ink"
              }`}
            >
              <span className={`grid h-8 w-14 place-items-center rounded-full transition-all duration-300 ${on ? "bg-brand/15 scale-100" : "scale-90"}`}>
                <Icon name={t.icon} className="h-6 w-6" />
              </span>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
