// User preferences for how a call behaves. Stored on this device only.

export type Mode = "live" | "careful"; // live = auto-speak faithfully; careful = confirm first
export type Engine = "direct" | "text"; // direct = speech-to-speech AI; text = STT → cleanup → TTS
export type Pause = "quick" | "normal" | "patient" | "manual";

export type Voice = "ai" | "mine"; // mine = the user's cloned voice

// Direct speech-to-speech is off: the OpenAI beta API it used has been removed.
export const DIRECT_READY = false;

export interface Prefs {
  voice: Voice;
  mode: Mode;
  engine: Engine;
  pause: Pause;
  review: boolean; // hear each line yourself and tap Send before the other person does
}

export const PAUSE_MS: Record<Pause, number> = {
  quick: 700,
  normal: 1500,
  patient: 2800,
  manual: Infinity, // only the user's "Send now" ends a turn
};

const KEY = "saaf.prefs";
const DEFAULTS: Prefs = { mode: "live", engine: "direct", pause: "normal", review: true, voice: "ai" };

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}
