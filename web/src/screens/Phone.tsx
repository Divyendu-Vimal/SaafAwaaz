import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { Icon, Notice } from "../components/Shared";
import { PhoneLink, type PhoneStatus } from "../lib/phone";

// Dial a real phone number. The call screen takes over once they answer.
export function Phone() {
  const { setScreen, startCall, setSession, t } = useStore();
  const [number, setNumber] = useState(() => localStorage.getItem("saaf.phone") || "+91");
  const [state, setState] = useState<PhoneStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const link = useRef<PhoneLink | null>(null);
  const handedOver = useRef(false);

  useEffect(() => () => {
    if (!handedOver.current) link.current?.close(); // left before an answer
  }, []);

  const clean = number.replace(/[\s()-]/g, "");

  function dial() {
    setErr(null);
    setState("preparing");
    localStorage.setItem("saaf.phone", clean);
    const l = new PhoneLink(clean, {
      onStatus: (s) => {
        setState(s);
        if (s !== "answered") return;
        handedOver.current = true;
        setSession(l);
        startCall({ id: "phone", name: clean, emoji: "" });
      },
      onFail: (code, message) => {
        setState(null);
        const known: Record<string, string> = {
          not_configured: t("phoneNotSet"),
          bad_number: t("phoneBadNumber"),
          server: t("phoneNoServer"),
          busy: t("phoneNotAnswered"),
          "no-answer": t("phoneNotAnswered"),
        };
        setErr(known[code] || message || t("phoneNotAnswered"));
      },
    });
    link.current = l;
  }

  function cancel() {
    link.current?.close();
    setState(null);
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
        <h1 className="text-2xl font-bold">{t("phoneTitle")}</h1>
      </div>

      <form
        className="card px-5 py-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!state) dial();
        }}
      >
        <label className="eyebrow block" htmlFor="phone-number">
          {t("phoneLabel")}
        </label>
        <input
          id="phone-number"
          type="tel"
          inputMode="tel"
          className="w-full rounded-xl border border-line bg-surface2 px-4 py-3 text-2xl tabular-nums focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
          value={number}
          disabled={!!state}
          onChange={(e) => setNumber(e.target.value)}
        />
        <p className="sub">{t("phoneHint")}</p>
        {state ? (
          <button type="button" className="btn-ghost w-full" onClick={cancel}>
            {t("phoneCancel")}
          </button>
        ) : (
          <button type="submit" className="btn-primary w-full" disabled={clean.length < 9}>
            <Icon name="phone" className="h-5 w-5" /> {t("phoneDial")}
          </button>
        )}
      </form>

      {state && (
        <div className="flex items-center justify-center gap-3 text-muted" role="status">
          <span className="h-3 w-3 rounded-full bg-accent live-dot" />
          <span className="text-base font-medium">{t(state === "preparing" ? "phonePreparing" : "phoneRinging")}</span>
        </div>
      )}
      {err && <Notice kind="bad">{err}</Notice>}
    </div>
  );
}
