import { useState } from "react";
import { useStore } from "../store";
import { Title, Icon, ContactAvatar } from "../components/Shared";
import { loadHistory, clearHistory } from "../lib/storage";

export function History() {
  const { contacts, t, cname, lang } = useStore();
  const [items, setItems] = useState(() => loadHistory());
  const find = (name: string) => contacts.find((c) => c.name === name);

  return (
    <div className="space-y-5">
      <Title hi={t("historyTitle")} en={t("historySub")} />

      {items.length === 0 ? (
        <div className="card px-6 py-12 text-center space-y-3">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-surface2 text-muted">
            <Icon name="clock" className="h-8 w-8" />
          </span>
          <div className="text-xl font-bold">{t("emptyTitle")}</div>
          <p className="sub">{t("emptySub")}</p>
        </div>
      ) : (
        <ul className="space-y-3 stagger">
          {items.map((c) => (
            <li key={c.id} className="card p-4">
              <div className="flex items-center gap-3">
                <ContactAvatar id={find(c.contactName)?.id || ""} name={c.contactName} size="h-11 w-11" />
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-bold truncate">{find(c.contactName) ? cname(find(c.contactName)!) : c.contactName}</div>
                  <div className="sub">{new Date(c.at).toLocaleString(lang === "en" ? "en-IN" : "hi-IN", { dateStyle: "medium", timeStyle: "short" })}</div>
                </div>
                <span className="chip bg-surface2 text-muted shrink-0">{t("turns", { n: c.turns })}</span>
              </div>
              <p className="text-base mt-3 leading-relaxed">{c.summary}</p>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <button
          className="btn-ghost w-full"
          onClick={() => {
            clearHistory();
            setItems([]);
          }}
        >
          {t("clearHistory")}
        </button>
      )}
    </div>
  );
}
