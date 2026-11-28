import { useState } from "react";
import { useStore } from "../store";
import { Title, Notice } from "../components/Shared";
import { loadHistory, clearHistory } from "../lib/storage";

export function History() {
  const { setScreen } = useStore();
  const [items, setItems] = useState(() => loadHistory());

  return (
    <div className="space-y-5">
      <Title hi="Call history" en="Your past calls (saved on this device)" />

      {items.length === 0 ? (
        <Notice kind="info">Abhi tak koi call nahi. Home se ek call kijiye.</Notice>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <div key={c.id} className="rounded-2xl bg-white border-2 border-slate-200 p-4">
              <div className="flex justify-between items-baseline">
                <div className="text-lg font-semibold">{c.contactName}</div>
                <div className="sub">{new Date(c.at).toLocaleString("en-IN")}</div>
              </div>
              <div className="text-lg mt-1">{c.summary}</div>
              <div className="sub mt-1">{c.turns} baar bole</div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button className="btn-primary" onClick={() => setScreen("home")}>
          ← Home
        </button>
        {items.length > 0 && (
          <button
            className="btn-ghost"
            onClick={() => {
              clearHistory();
              setItems([]);
            }}
          >
            History saaf karein
          </button>
        )}
      </div>
    </div>
  );
}
