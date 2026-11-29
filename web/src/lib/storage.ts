import type { Profile, Contact, CallSummary } from "./types";

// All persistence is browser localStorage — no database, per the spec.

const K_PROFILE = "saaf.profile";
const K_CONTACTS = "saaf.contacts";
const K_HISTORY = "saaf.history";

export const SEED_CONTACTS: Contact[] = [
  { id: "clinic", name: "Clinic", emoji: "🏥", aliases: ["क्लीनिक", "क्लिनिक", "klinik"] },
  { id: "bank", name: "Bank", emoji: "🏦", aliases: ["बैंक", "baink"] },
  { id: "beta", name: "Beta", emoji: "👨", aliases: ["बेटा"] },
  { id: "delivery", name: "Delivery", emoji: "📦", aliases: ["डिलीवरी", "dilivari"] },
];

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / quota — fail silently; app still works for the session.
  }
}

export function loadProfile(): Profile | null {
  return read<Profile | null>(K_PROFILE, null);
}

export function saveProfile(p: Profile): void {
  write(K_PROFILE, p);
}

export function clearProfile(): void {
  try {
    localStorage.removeItem(K_PROFILE);
  } catch {
    /* ignore */
  }
}

export function loadContacts(): Contact[] {
  const c = read<Contact[]>(K_CONTACTS, []);
  if (!c.length) {
    write(K_CONTACTS, SEED_CONTACTS);
    return SEED_CONTACTS;
  }
  return c;
}

export function loadHistory(): CallSummary[] {
  return read<CallSummary[]>(K_HISTORY, []);
}

export function addHistory(entry: CallSummary): void {
  const all = loadHistory();
  all.unshift(entry);
  write(K_HISTORY, all.slice(0, 50));
}

export function clearHistory(): void {
  write(K_HISTORY, []);
}
