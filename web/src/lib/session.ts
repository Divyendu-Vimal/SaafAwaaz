import Peer, { type DataConnection, type MediaConnection } from "peerjs";
import type { Lang } from "./types";

// Two-device call. The speaker's device hosts; the listener joins with a 6-digit
// code in any browser (no app, no account). Text and audio ride a WebRTC data
// channel; the speaker's own voice (Raw mic) rides a WebRTC audio track.
// PeerJS's free cloud broker is used only to introduce the two devices.

export type Msg =
  | { t: "hello"; name: string; lang: Lang }
  | { t: "say"; text: string; lang: Lang } // speak this text on the listener's device
  | { t: "text"; text: string } // caption only (audio arrives separately)
  | { t: "audio"; mime: string; data: ArrayBuffer } // ready-made voice (e.g. ElevenLabs)
  | { t: "pcm"; data: ArrayBuffer } // Direct voice chunk, 24 kHz PCM16
  | { t: "flush" } // drop queued audio
  | { t: "caption"; text: string } // listener → speaker: what the listener said
  | { t: "raw"; on: boolean } // speaker's own voice is live
  | { t: "talking"; on: boolean } // listener started/stopped replying (speaker pauses their mic)
  | { t: "end" };

export interface SessionEvents {
  onMessage?: (m: Msg) => void;
  onConnected?: () => void;
  onClosed?: () => void;
  onSendError?: () => void; // a line could not be delivered
  onError?: (kind: "bad-code" | "broker" | "other") => void;
  onRemoteStream?: (s: MediaStream) => void;
}

const PREFIX = "saafawaaz-";

export function newCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function playStream(stream: MediaStream): void {
  const a = new Audio();
  a.srcObject = stream;
  a.autoplay = true;
  void a.play().catch(() => {});
}

// What the call screen needs from any line: another device, or a phone call.
export interface Link {
  connected: boolean;
  send(m: Msg): void;
  setRaw(on: boolean): void;
  setTalking(on: boolean): void;
  setEvents(ev: SessionEvents): void;
  close(): void;
}

export class Session implements Link {
  connected = false;
  private peer: Peer;
  private conn: DataConnection | null = null;
  private mic: MediaStream | null = null; // this device's mic stream sent to the other side
  private call: MediaConnection | null = null;

  private constructor(public role: "host" | "guest", public code: string, private ev: SessionEvents, id?: string) {
    this.peer = id ? new Peer(id) : new Peer();
    this.peer.on("error", (e: any) => {
      const kind = e?.type === "peer-unavailable" ? "bad-code" : e?.type === "unavailable-id" ? "other" : "broker";
      this.ev.onError?.(kind);
    });
  }

  // ----- Speaker side -----
  static host(ev: SessionEvents, hello: { name: string; lang: Lang }): Session {
    const code = newCode();
    const s = new Session("host", code, ev, PREFIX + code);
    s.peer.on("connection", (c) => {
      if (s.conn) return; // one listener per call
      s.attach(c);
      c.on("open", async () => {
        c.send({ t: "hello", ...hello } satisfies Msg);
        // Raw-mic track: always connected, silent until the speaker bypasses the filter.
        try {
          s.mic = await navigator.mediaDevices.getUserMedia({
            audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
          });
          s.mic.getAudioTracks().forEach((t) => (t.enabled = false));
          s.call = s.peer.call(c.peer, s.mic);
          s.call.on("stream", (st) => {
            s.ev.onRemoteStream?.(st);
            playStream(st);
          });
        } catch {
          /* no mic: text and cleaned audio still work */
        }
      });
    });
    return s;
  }

  // ----- Listener side -----
  static join(code: string, ev: SessionEvents): Session {
    const s = new Session("guest", code, ev);
    s.peer.on("open", () => {
      const c = s.peer.connect(PREFIX + code, { reliable: true });
      s.attach(c);
    });
    s.peer.on("call", async (call) => {
      try {
        s.mic = await navigator.mediaDevices.getUserMedia({
          audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
        });
        s.mic.getAudioTracks().forEach((t) => (t.enabled = false)); // push-to-talk
      } catch {
        s.mic = null;
      }
      call.answer(s.mic || undefined);
      call.on("stream", (st) => {
        s.ev.onRemoteStream?.(st);
        playStream(st);
      });
      s.call = call;
    });
    return s;
  }

  // Swap the event handlers (the call screen takes over from the share screen).
  setEvents(ev: SessionEvents): void {
    this.ev = ev;
  }

  private attach(c: DataConnection) {
    this.conn = c;
    c.on("open", () => {
      this.connected = true;
      this.ev.onConnected?.();
    });
    c.on("data", (d) => this.ev.onMessage?.(d as Msg));
    c.on("close", () => {
      this.connected = false;
      this.ev.onClosed?.();
    });
  }

  send(m: Msg): void {
    if (this.conn && this.conn.open) this.conn.send(m);
  }

  // Speaker: let the raw mic through (or not).
  setRaw(on: boolean): void {
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = on));
    this.send({ t: "raw", on });
  }

  // Listener: push-to-talk.
  setTalking(on: boolean): void {
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = on));
  }

  close(): void {
    try {
      this.mic?.getTracks().forEach((t) => t.stop());
      this.call?.close();
      this.conn?.close();
      this.peer.destroy();
    } catch {
      /* ignore */
    }
    this.connected = false;
  }
}
