import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { Icon, Notice } from "../components/Shared";
import { Session } from "../lib/session";
import type { Contact } from "../lib/types";

// The speaker starts a call to another device: show a code, wait for the
// listener to join, then go to the call screen.
export function Share() {
  const { profile, setScreen, startCall, setSession, t } = useStore();
  const [session, setLocal] = useState<Session | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const handedOver = useRef(false);

  useEffect(() => {
    const s = Session.host(
      {
        onConnected: () => {
          handedOver.current = true;
          setSession(s);
          const demo: Contact = { id: "demo", name: "Listener", emoji: "" };
          startCall(demo);
        },
        onError: (k) => setErr(k === "other" ? "Please try again." : t("brokerDown")),
      },
      { name: profile!.name, lang: profile!.lang }
    );
    setLocal(s);
    return () => {
      // Leaving this screen without a listener: tear the session down.
      if (!handedOver.current) s.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const link = session ? `${location.origin}/?join=${session.code}` : "";
  const spaced = session ? `${session.code.slice(0, 3)} ${session.code.slice(3)}` : "······";

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="space-y-6 stagger">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setScreen("home")}
          aria-label={t("back")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-surface hover:border-brand/60 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
        >
          <Icon name="arrowLeft" className="h-5 w-5" />
        </button>
        <h1 className="text-2xl font-bold">{t("demoCall")}</h1>
      </div>

      <section className="card px-5 py-8 text-center space-y-4">
        <p className="eyebrow">{t("shareTitle")}</p>
        <div className="text-6xl font-bold tracking-[0.12em] text-brandText tabular-nums">{spaced}</div>
        <p className="sub">{t("shareSub")}</p>
        <div className="mx-auto max-w-xs break-all rounded-xl bg-surface2 px-3 py-2 text-sm text-muted">{link}</div>
        <button className="btn-ghost w-full" onClick={copy} disabled={!session}>
          <Icon name={copied ? "check" : "chat"} className="h-5 w-5" /> {copied ? t("linkCopied") : t("copyLink")}
        </button>
      </section>

      {err ? (
        <Notice kind="bad">{err}</Notice>
      ) : (
        <div className="flex items-center justify-center gap-3 text-muted">
          <span className="h-3 w-3 rounded-full bg-accent live-dot" />
          <span className="text-base font-medium">{t("waitingDevice")}</span>
        </div>
      )}

      <button
        className="btn-ghost w-full"
        onClick={() => {
          session?.close();
          handedOver.current = true; // already closed
          startCall({ id: "demo", name: "Listener", emoji: "" });
        }}
      >
        {t("soloDemo")}
      </button>
    </div>
  );
}
