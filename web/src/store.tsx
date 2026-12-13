import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AppStatus, Contact, Lang, Profile } from "./lib/types";
import { tr, contactLabel, type Key } from "./lib/i18n";
import { loadPrefs, savePrefs, type Prefs } from "./lib/prefs";
import type { Link } from "./lib/session";
import { fetchStatus } from "./lib/api";
import { loadContacts, loadProfile, saveProfile } from "./lib/storage";

export type Screen = "setup" | "home" | "call" | "settings" | "history" | "share" | "phone" | "voice" | "listener";

interface Store {
  status: AppStatus;
  profile: Profile | null;
  contacts: Contact[];
  screen: Screen;
  activeContact: Contact | null;
  setScreen: (s: Screen) => void;
  startCall: (c: Contact) => void;
  setProfile: (p: Profile) => void;
  // The one language the whole app uses (chosen at onboarding).
  lang: Lang;
  setUiLang: (l: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  cname: (c: Contact) => string; // contact name in the chosen language
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  session: Link | null; // two-device call, when one is active
  setSession: (s: Link | null) => void;
  joinCode: string; // from a ?join=123456 link
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppStatus>({ openai: false, elevenlabs: false, mode: "free" });
  const [profile, setProfileState] = useState<Profile | null>(() => loadProfile());
  const [contacts] = useState<Contact[]>(() => loadContacts());
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [uiLang, setUiLangState] = useState<Lang>(() => {
    try {
      const l = localStorage.getItem("saaf.uiLang");
      return l === "hi" || l === "en" || l === "both" ? l : "en";
    } catch {
      return "en";
    }
  });
  const joinCode = (() => {
    try {
      return new URLSearchParams(location.search).get("join")?.replace(/\D/g, "").slice(0, 6) || "";
    } catch {
      return "";
    }
  })();
  const [prefs, setPrefsState] = useState<Prefs>(() => loadPrefs());
  const [session, setSession] = useState<Link | null>(null);
  const [screen, setScreen] = useState<Screen>(() =>
    joinCode ? "listener" : loadProfile() ? "home" : "setup"
  );

  useEffect(() => {
    fetchStatus().then(setStatus);
  }, []);

  const setProfile = (p: Profile) => {
    saveProfile(p);
    setProfileState(p);
  };

  const lang: Lang = profile?.lang ?? uiLang;
  const setUiLang = (l: Lang) => {
    try {
      localStorage.setItem("saaf.uiLang", l);
    } catch {
      /* ignore */
    }
    setUiLangState(l);
  };
  const t = (key: Key, vars?: Record<string, string | number>) => tr(lang, key, vars);
  const cname = (c: Contact) => contactLabel(lang, c.id, c.name);

  const setPrefs = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    savePrefs(next);
    setPrefsState(next);
  };

  const startCall = (c: Contact) => {
    setActiveContact(c);
    setScreen("call");
  };

  return (
    <Ctx.Provider
      value={{ status, profile, contacts, screen, activeContact, setScreen, startCall, setProfile, lang, setUiLang, t, cname, prefs, setPrefs, session, setSession, joinCode }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}
