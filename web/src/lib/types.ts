// Shared types for Saaf Awaaz.

export type Lang = "hi" | "en" | "both";

export interface ProfilePhrase {
  // The correct text we showed the user.
  text: string;
  // What the recogniser heard when they said it (their personal mapping).
  heard: string;
}

export interface Contact {
  id: string;
  name: string; // display name, e.g. "Clinic"
  emoji: string;
  aliases?: string[]; // spoken variants (incl. Devanagari) to match against
}

export interface CallSummary {
  id: string;
  contactName: string;
  at: number; // epoch ms
  summary: string;
  turns: number;
}

export interface Profile {
  name: string;
  lang: Lang;
  phrases: ProfilePhrase[];
  voiceId?: string; // ElevenLabs clone id (Enhanced mode only)
}

export interface AppStatus {
  openai: boolean;
  elevenlabs: boolean;
  fish?: boolean; // Fish Audio key set: "My voice" available
  cleaners?: string[]; // e.g. ["groq", "gemini"], in the order tried
  llm?: boolean; // a language model cleans the text
  mode: "free" | "enhanced";
}

// One line shown in a call panel.
export interface CallLine {
  who: "system" | "you" | "caller";
  text: string;
  ok?: boolean; // green tick when confirmed/spoken
}
