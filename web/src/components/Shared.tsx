import type { AppStatus } from "../lib/types";

// Small "Free mode" / "Enhanced mode" badge shown in the header.
export function ModeBadge({ status }: { status: AppStatus }) {
  const enhanced = status.mode === "enhanced";
  return (
    <span
      className={`rounded-full px-4 py-2 text-base font-semibold ${
        enhanced ? "bg-good text-white" : "bg-slate-200 text-ink"
      }`}
      title={enhanced ? "AI keys set" : "Runs fully in the browser"}
    >
      {enhanced ? "✨ Enhanced mode" : "🆓 Free mode"}
    </span>
  );
}

// Live waveform bars driven by a 0..1 level value.
export function Waveform({ level, active }: { level: number; active: boolean }) {
  const bars = 7;
  return (
    <div className="flex items-end justify-center gap-1.5 h-16" aria-hidden>
      {Array.from({ length: bars }).map((_, i) => {
        const center = 1 - Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
        const h = active ? 12 + level * 48 * (0.4 + center * 0.6) : 8;
        return (
          <div
            key={i}
            className={`w-3 rounded-full ${active ? "bg-brand" : "bg-slate-300"}`}
            style={{ height: `${h}px`, transition: "height 80ms linear" }}
          />
        );
      })}
    </div>
  );
}

// Big heading + optional English sub-label (bilingual pattern used everywhere).
export function Title({ hi, en }: { hi: string; en?: string }) {
  return (
    <div>
      <h1 className="text-2xl font-bold leading-tight">{hi}</h1>
      {en && <p className="sub mt-1">{en}</p>}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "info" | "warn" | "bad"; children: React.ReactNode }) {
  const map = {
    info: "bg-blue-50 text-brandDark border-blue-200",
    warn: "bg-amber-50 text-warn border-amber-200",
    bad: "bg-red-50 text-bad border-red-200",
  } as const;
  return (
    <div className={`rounded-xl border-2 px-4 py-3 text-base ${map[kind]}`} role="status">
      {children}
    </div>
  );
}
