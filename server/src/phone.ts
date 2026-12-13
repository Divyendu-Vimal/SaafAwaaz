// Real phone calls through Twilio, for running on your own machine.
//   browser  <- ws /api/phone/ws (local only) ->  this server
//   Twilio   <- wss <tunnel>/media (public)   ->  a separate port (3001)
// Only the media port is exposed to the internet, and it accepts a stream only
// with the one-time token of the call we just placed. The API stays local.
import { createServer, type IncomingMessage, type Server } from "http";
import { spawn, type ChildProcess } from "child_process";
import { randomBytes } from "crypto";
import { readFileSync } from "fs";
import path from "path";
import { WebSocketServer, WebSocket } from "ws";

const MEDIA_PORT = 3001;

// Read on every dial, so editing .env needs no restart.
function config() {
  const vars: Record<string, string> = {};
  try {
    for (const line of readFileSync(path.resolve(__dirname, "..", "..", ".env"), "utf8").split("\n")) {
      const m = line.match(/^\s*(TWILIO_[A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* no .env: fall back to the environment */
  }
  const get = (k: string) => vars[k] || process.env[k] || "";
  return { sid: get("TWILIO_ACCOUNT_SID"), token: get("TWILIO_AUTH_TOKEN"), from: get("TWILIO_NUMBER") };
}

// ---- G.711 mu-law <-> PCM16 ----
function toMulaw(sample: number): number {
  const sign = sample < 0 ? 0x80 : 0;
  let s = Math.min(Math.abs(sample), 32635) + 132;
  let exp = 7;
  for (let mask = 0x4000; !(s & mask) && exp > 0; mask >>= 1) exp--;
  return ~(sign | (exp << 4) | ((s >> (exp + 3)) & 0x0f)) & 0xff;
}
function fromMulaw(byte: number): number {
  const u = ~byte & 0xff;
  const s = ((((u & 0x0f) << 3) + 132) << ((u >> 4) & 7)) - 132;
  return u & 0x80 ? -s : s;
}

// ---- The one active call ----
interface Call {
  client: WebSocket;
  token: string;
  sid: string;
  media: WebSocket | null;
  streamSid: string;
  inbound: Buffer[];
  poll?: NodeJS.Timeout;
}
let call: Call | null = null;

const tell = (ws: WebSocket, msg: object) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
};

async function twilio(pathPart: string, body?: Record<string, string>): Promise<any> {
  const { sid, token } = config();
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}${pathPart}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: body ? new URLSearchParams(body).toString() : undefined,
  });
  const json: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.message || `Twilio error ${r.status}`);
  return json;
}

// ---- Public tunnel to the media port (started on first use) ----
let tunnel: { proc: ChildProcess; url: Promise<string> } | null = null;

function tunnelUrl(): Promise<string> {
  if (tunnel) return tunnel.url;
  const proc = spawn("ngrok", ["http", `127.0.0.1:${MEDIA_PORT}`, "--log=stdout", "--log-format=json"], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const url = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Tunnel did not start in time")), 30000);
    let problem = "";
    let buffered = "";
    const read = (d: Buffer) => {
      const lines = (buffered + String(d)).split("\n");
      buffered = lines.pop() || "";
      for (const line of lines) {
        // Errors arrive as JSON log lines or as plain "ERROR: ..." text.
        if (/ERR_NGROK_\d+/.test(line)) problem = line.match(/ERR_NGROK_\d+/)![0];
        const host = line.match(/"url":"https:\/\/([^"\/]+)"/)?.[1];
        if (host && line.includes("started tunnel")) {
          clearTimeout(timer);
          resolve(host);
        }
      }
    };
    proc.stdout!.on("data", read);
    proc.stderr!.on("data", read);
    proc.on("error", () => reject(new Error("ngrok is not installed")));
    proc.on("close", () => {
      clearTimeout(timer);
      tunnel = null;
      reject(
        new Error(
          problem === "ERR_NGROK_4018" || problem === "ERR_NGROK_105"
            ? "ngrok needs your authtoken. Run: ngrok config add-authtoken <token>"
            : `Tunnel stopped ${problem}`.trim()
        )
      );
    });
  });
  url.catch(() => {
    proc.kill();
    tunnel = null;
  });
  tunnel = { proc, url };
  return url;
}
process.on("exit", () => tunnel?.proc.kill());
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => process.exit(0));

function endCall(reason: string) {
  const c = call;
  if (!c) return;
  call = null;
  console.log("phone: ended", reason);
  clearInterval(c.poll);
  tell(c.client, { t: "ended", reason });
  c.media?.close();
  if (c.sid) twilio(`/Calls/${c.sid}.json`, { Status: "completed" }).catch(() => {});
  c.client.close();
}

async function dial(client: WebSocket, to: string) {
  const { sid, token, from } = config();
  if (!sid || !token || !from) return tell(client, { t: "error", code: "not_configured" });
  if (!/^\+[1-9]\d{7,14}$/.test(to)) return tell(client, { t: "error", code: "bad_number" });
  if (call) return tell(client, { t: "error", code: "busy" });

  const c: Call = { client, token: randomBytes(24).toString("hex"), sid: "", media: null, streamSid: "", inbound: [] };
  call = c;
  try {
    tell(client, { t: "preparing" });
    const host = await tunnelUrl();
    if (call !== c) return; // hung up while we were preparing
    const created = await twilio("/Calls.json", {
      To: to,
      From: from,
      Twiml: `<Response><Connect><Stream url="wss://${host}/media"><Parameter name="token" value="${c.token}"/></Stream></Connect></Response>`,
    });
    c.sid = created.sid;
    if (call !== c) {
      await twilio(`/Calls/${c.sid}.json`, { Status: "completed" });
      return;
    }
    tell(client, { t: "ringing" });
    // No webhooks: ask Twilio whether the call was refused, missed or finished.
    c.poll = setInterval(async () => {
      try {
        const { status } = await twilio(`/Calls/${c.sid}.json`);
        if (["busy", "failed", "no-answer", "canceled", "completed"].includes(status) && call === c) endCall(status);
      } catch {
        /* try again next tick */
      }
    }, 2500);
  } catch (err: any) {
    console.error("phone dial failed:", err.message);
    tell(client, { t: "error", code: "twilio", message: err.message });
    if (call === c) call = null;
  }
}

// Twilio's side of the call.
function onMedia(ws: WebSocket) {
  ws.on("message", (raw) => {
    let m: any;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (m.event === "start") {
      if (!call || m.start?.customParameters?.token !== call.token) return ws.close();
      call.media = ws;
      call.streamSid = m.start.streamSid;
      console.log("phone: answered");
      tell(call.client, { t: "answered" });
      return;
    }
    if (!call || call.media !== ws) return;
    if (m.event === "media") {
      call.inbound.push(Buffer.from(m.media.payload, "base64"));
      if (call.inbound.length >= 5) {
        // ~100 ms per packet keeps playback smooth.
        const mu = Buffer.concat(call.inbound.splice(0));
        const pcm = Buffer.alloc(mu.length * 2);
        for (let i = 0; i < mu.length; i++) pcm.writeInt16LE(fromMulaw(mu[i]), i * 2);
        if (call.client.readyState === WebSocket.OPEN) call.client.send(pcm);
      }
    } else if (m.event === "stop") {
      endCall("completed");
    }
  });
  ws.on("close", () => {
    if (call?.media === ws) endCall("completed");
  });
}

// Your browser's side: 8 kHz PCM16 in binary frames is played to the phone.
function onClient(ws: WebSocket) {
  ws.on("message", (raw, isBinary) => {
    if (isBinary) {
      const pcm = raw as Buffer;
      if (!call || call.client !== ws || !call.media) {
        console.log("phone: audio dropped, no line");
        return;
      }
      // Whole lines only (not the small live-mic chunks).
      if (pcm.length > 8000) console.log(`phone: sent ${(pcm.length / 16000).toFixed(1)}s of speech`);
      const mu = Buffer.alloc(pcm.length >> 1);
      for (let i = 0; i < mu.length; i++) mu[i] = toMulaw(pcm.readInt16LE(i * 2));
      call.media.send(
        JSON.stringify({ event: "media", streamSid: call.streamSid, media: { payload: mu.toString("base64") } })
      );
      return;
    }
    let m: any;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (m.t === "dial") void dial(ws, String(m.to || ""));
    if (call?.client !== ws) return;
    if (m.t === "clear" && call.media) call.media.send(JSON.stringify({ event: "clear", streamSid: call.streamSid }));
    if (m.t === "hangup") endCall("completed");
  });
  ws.on("close", () => {
    if (call?.client === ws) endCall("completed");
  });
}

// Calls cost money: only this machine may place them.
export function isLocal(req: IncomingMessage): boolean {
  const loop = (a: string) => /^(::1|(::ffff:)?127\.)/.test(a);
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").filter(Boolean);
  const origin = String(req.headers.origin || "");
  return (
    loop(req.socket.remoteAddress || "") &&
    forwarded.every((a) => loop(a.trim())) &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  );
}

export function attachPhone(server: Server): void {
  const clients = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    if (req.url !== "/api/phone/ws" || !isLocal(req)) return socket.destroy();
    clients.handleUpgrade(req, socket, head, onClient);
  });

  const media = createServer((_req, res) => res.writeHead(404).end());
  const streams = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  media.on("upgrade", (req, socket, head) => {
    if (req.url !== "/media") return socket.destroy();
    streams.handleUpgrade(req, socket, head, onMedia);
  });
  media.listen(MEDIA_PORT, "127.0.0.1");
}
