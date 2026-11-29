import { useState } from "react";
import type { AppStatus } from "../lib/types";
import { getTheme, setTheme, type Theme } from "../lib/theme";

// ---- Light/dark toggle (header) ----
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
      className="grid h-10 w-10 place-items-center rounded-full bg-white/15 ring-1 ring-white/25 text-lg transition hover:bg-white/25 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
    >
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  );
}

// ---- Brand sound-wave mark (used in the header) ----
export function WaveMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M3 12h0.01" />
        <path d="M7 9v6" />
        <path d="M11 5.5v13" />
        <path d="M15 8v8" />
        <path d="M19 10.5v3" />
      </g>
    </svg>
  );
}

// ---- Hero illustration: a voice being cleaned into clear sound ----
export function HeroMark() {
  return (
    <div className="relative mx-auto h-28 w-28 animate-floaty">
      <div className="absolute inset-0 rounded-full bg-brand/15 blur-xl" />
      <svg viewBox="0 0 120 120" className="relative h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="hg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="54" fill="url(#hg)" opacity="0.12" />
        <circle cx="60" cy="60" r="40" fill="url(#hg)" opacity="0.14" />
        {/* mic */}
        <rect x="49" y="34" width="22" height="38" rx="11" fill="url(#hg)" />
        <path d="M42 58a18 18 0 0 0 36 0" stroke="url(#hg)" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M60 76v10" stroke="url(#hg)" strokeWidth="5" strokeLinecap="round" />
        <path d="M50 90h20" stroke="url(#hg)" strokeWidth="5" strokeLinecap="round" />
        {/* clean waves */}
        <g stroke="#0d9488" strokeWidth="4" strokeLinecap="round" opacity="0.9">
          <path d="M88 50c4 4 4 16 0 20" fill="none" />
          <path d="M98 44c8 8 8 24 0 32" fill="none" />
        </g>
      </svg>
    </div>
  );
}

// Small "Free mode" / "Enhanced mode" badge shown in the header.
export function ModeBadge({ status }: { status: AppStatus }) {
  const enhanced = status.mode === "enhanced";
  return (
    <span
      className={`chip ${
        enhanced ? "bg-white text-brand" : "bg-white/15 text-white ring-1 ring-white/30"
      }`}
      title={enhanced ? "AI keys set" : "Runs fully in the browser"}
    >
      <span
        className={`h-2 w-2 rounded-full ${enhanced ? "bg-good live-dot" : "bg-emerald-300 live-dot"}`}
      />
      {enhanced ? "Enhanced" : "Free mode"}
    </span>
  );
}

// Live waveform bars driven by a 0..1 level value.
export function Waveform({ level, active }: { level: number; active: boolean }) {
  const bars = 11;
  return (
    <div
      className={`flex items-center justify-center gap-1.5 h-16 transition-opacity ${
        active ? "opacity-100" : "opacity-60"
      }`}
      aria-hidden
    >
      {Array.from({ length: bars }).map((_, i) => {
        const center = 1 - Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
        const h = active ? 10 + level * 52 * (0.3 + center * 0.7) : 8 + center * 6;
        return (
          <div
            key={i}
            className={`w-2.5 rounded-full ${
              active ? "bg-gradient-to-t from-brand to-brand2" : "bg-line"
            }`}
            style={{ height: `${h}px`, transition: "height 90ms ease-out" }}
          />
        );
      })}
    </div>
  );
}

// Big heading + optional English sub-label (bilingual pattern used everywhere).
export function Title({ hi, en, center }: { hi: string; en?: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : ""}>
      <h1 className="text-xl font-bold leading-tight text-ink">{hi}</h1>
      {en && <p className="sub mt-1.5">{en}</p>}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "info" | "warn" | "bad"; children: React.ReactNode }) {
  const map = {
    info: { cls: "bg-brand/10 text-brandText border-brand/25", icon: "ℹ️" },
    warn: { cls: "bg-warn/10 text-warnText border-warn/30", icon: "⚠️" },
    bad: { cls: "bg-bad/10 text-badText border-bad/30", icon: "⛔" },
  } as const;
  const { cls, icon } = map[kind];
  return (
    <div
      className={`flex gap-3 rounded-2xl border px-4 py-3.5 text-base shadow-soft animate-fadeInUp ${cls}`}
      role="status"
    >
      <span className="shrink-0 leading-tight" aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
