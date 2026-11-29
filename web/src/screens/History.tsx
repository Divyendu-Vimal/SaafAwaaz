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
        <div className="card p-8 text-center space-y-2">
          <div className="text-5xl">🕑</div>
          <div className="text-lg font-semibold">Abhi tak koi call nahi</div>
          <p className="sub">Home se ek call kijiye.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <div key={c.id} className="card p-4">
              <div className="flex justify-between items-center gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand/10 text-lg">📞</span>
                  <div className="text-lg font-bold truncate">{c.contactName}</div>
                </div>
                <div className="sub shrink-0">{new Date(c.at).toLocaleString("en-IN")}</div>
              </div>
              <div className="text-base mt-2 leading-relaxed">{c.summary}</div>
              <div className="mt-2">
                <span className="chip bg-slate-100 text-muted">{c.turns} baar bole</span>
              </div>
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
