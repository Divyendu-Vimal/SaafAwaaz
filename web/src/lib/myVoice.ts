// The user's cloned voice. Recordings stay in this browser (IndexedDB); only the
// voice id returned by the provider is kept beside them.

export interface Clip {
  index: number;
  text: string;
  blob: Blob; // 24 kHz mono WAV, silence trimmed
  seconds: number;
}

const ID_KEY = "saaf.voice";

export function myVoiceId(): string {
  return localStorage.getItem(ID_KEY) || "";
}

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("saaf-voice", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("clips", { keyPath: "index" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("clips", mode);
      const req = run(tx.objectStore("clips"));
      tx.oncomplete = () => {
        open.result.close();
        resolve(req.result);
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

export const saveClip = (c: Clip) => store("readwrite", (s) => s.put(c));
export const loadClips = () => store<Clip[]>("readonly", (s) => s.getAll());

// Any recording -> trimmed 24 kHz mono WAV.
export async function toWav(recording: Blob): Promise<{ blob: Blob; seconds: number }> {
  const rate = 24000;
  const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await recording.arrayBuffer());
  const data = audio.getChannelData(0);
  let start = 0;
  let end = data.length - 1;
  while (start < end && Math.abs(data[start]) < 0.012) start++;
  while (end > start && Math.abs(data[end]) < 0.012) end--;
  const pad = rate * 0.15;
  const cut = data.subarray(Math.max(0, start - pad), Math.min(data.length, end + pad));

  const view = new DataView(new ArrayBuffer(44 + cut.length * 2));
  const tag = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  view.setUint32(4, 36 + cut.length * 2, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, cut.length * 2, true);
  for (let i = 0; i < cut.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, cut[i])) * 32767, true);
  return { blob: new Blob([view], { type: "audio/wav" }), seconds: cut.length / rate };
}

export async function createVoice(clips: Clip[]): Promise<void> {
  const form = new FormData();
  clips.forEach((c) => form.append("samples", c.blob, `clip-${c.index}.wav`));
  form.append("texts", JSON.stringify(clips.map((c) => c.text)));
  form.append("consent", "yes");
  const r = await fetch("/api/my-voice", { method: "POST", body: form });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.voiceId) throw new Error(data.message || data.error || `Error ${r.status}`);
  const old = myVoiceId();
  localStorage.setItem(ID_KEY, data.voiceId);
  if (old) void fetch(`/api/my-voice/${old}`, { method: "DELETE" }).catch(() => {});
}

// Removes the voice at the provider and the recordings on this device.
export async function deleteVoice(): Promise<void> {
  const id = myVoiceId();
  if (id) {
    const r = await fetch(`/api/my-voice/${id}`, { method: "DELETE" });
    if (!r.ok) throw new Error("delete failed");
    localStorage.removeItem(ID_KEY);
  }
  await store("readwrite", (s) => s.clear());
}
