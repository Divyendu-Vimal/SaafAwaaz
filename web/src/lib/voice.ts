import type { AppStatus, Lang, Profile } from "./types";
import { enhancedTts } from "./api";
import { speak } from "./speech";
import { loadPrefs } from "./prefs";
import { myVoiceId } from "./myVoice";

// Set when "My voice" was asked for but another voice had to be used.
export let myVoiceFailed = false;

// The cloned voice id to use for this line, or "" for the AI voice.
export function chosenVoice(status: AppStatus): string {
  return status.fish && loadPrefs().voice === "mine" ? myVoiceId() : "";
}

// Turns a line into a real audio file, so what you preview is byte-for-byte what
// the listener hears. Order: your ElevenLabs voice, then the local server's
// system voice. Returns null if neither exists (caller uses the browser voice).
export async function makeVoice(
  text: string,
  lang: Lang,
  profile: Profile,
  status: AppStatus,
  forceAi = false
): Promise<Blob | null> {
  const voiceId = forceAi ? "" : chosenVoice(status);
  if (voiceId) myVoiceFailed = false;
  try {
    if (!voiceId && status.elevenlabs) {
      const url = await enhancedTts(text, profile.voiceId);
      if (url) {
        const blob = await (await fetch(url)).blob();
        URL.revokeObjectURL(url);
        return blob;
      }
    }
    const r = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang, voiceId: voiceId || undefined }),
    });
    if (!r.ok || !r.headers.get("content-type")?.startsWith("audio/")) return null;
    if (voiceId) myVoiceFailed = r.headers.get("x-voice") !== "mine";
    return await r.blob();
  } catch {
    if (voiceId) myVoiceFailed = true;
    return null;
  }
}

let current: HTMLAudioElement | null = null;

export function stopBlob(): void {
  current?.pause();
  current = null;
}

// Plays audio; resolves false if the browser blocked it or it couldn't play.
export function playBlob(blob: Blob): Promise<boolean> {
  stopBlob();
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    current = a;
    const done = (ok: boolean) => {
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    a.onended = () => done(true);
    a.onpause = () => done(true);
    a.onerror = () => done(false);
    a.play().catch(() => done(false));
  });
}

// Length of a clip in milliseconds (used to wait before listening again).
export function blobMs(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const a = new Audio();
    const done = (ms: number) => {
      URL.revokeObjectURL(url);
      resolve(ms);
    };
    a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration * 1000 : 3000);
    a.onerror = () => done(3000);
    a.src = url;
  });
}

// Say something on this device: real audio if possible, else the browser voice.
export async function sayHere(
  text: string,
  lang: Lang,
  profile: Profile,
  status: AppStatus,
  forceAi = false
): Promise<void> {
  const blob = await makeVoice(text, lang, profile, status, forceAi);
  if (blob && (await playBlob(blob))) return;
  await speak(text, lang);
}
