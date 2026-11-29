import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { AppStatus, Contact, Profile } from "./lib/types";
import { fetchStatus } from "./lib/api";
import { loadContacts, loadProfile, saveProfile } from "./lib/storage";

export type Screen = "setup" | "home" | "call" | "settings" | "history";

// The 10 everyday training phrases from the spec. "Ramesh" is a template token
// that TrainStep replaces with the user's saved name.
export const TRAINING_PHRASES: string[] = [
  "Mujhe doctor se milna hai",
  "Kal subah aaunga",
  "Mera naam Ramesh hai",
  "Haan",
  "Nahi",
  "Dhanyavaad",
  "Kitne paise hue?",
  "Ek minute rukiye",
  "Main baad mein call karunga",
  "Appointment chahiye",
];

interface Store {
  status: AppStatus;
  profile: Profile | null;
  contacts: Contact[];
  screen: Screen;
  activeContact: Contact | null;
  setScreen: (s: Screen) => void;
  startCall: (c: Contact) => void;
  setProfile: (p: Profile) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppStatus>({ openai: false, elevenlabs: false, mode: "free" });
  const [profile, setProfileState] = useState<Profile | null>(() => loadProfile());
  const [contacts] = useState<Contact[]>(() => loadContacts());
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [screen, setScreen] = useState<Screen>(() => (loadProfile() ? "home" : "setup"));

  useEffect(() => {
    fetchStatus().then(setStatus);
  }, []);

  const setProfile = (p: Profile) => {
    saveProfile(p);
    setProfileState(p);
  };

  const startCall = (c: Contact) => {
    setActiveContact(c);
    setScreen("call");
  };

  return (
    <Ctx.Provider
      value={{ status, profile, contacts, screen, activeContact, setScreen, startCall, setProfile }}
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
