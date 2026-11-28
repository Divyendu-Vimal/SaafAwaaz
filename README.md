# Saaf Awaaz — साफ़ आवाज़

**Speak normally. We clean it up and say it clearly to the other person.**

Saaf Awaaz helps people whose speech is hard to understand — after a stroke, or
with cerebral palsy, Parkinson's, or a severe stammer — be understood on phone
calls. The user talks in their own way; the app removes stammers and fillers,
snaps the sentence to what they meant, and re-speaks it clearly to the caller.
The whole task is done **by voice**; tapping is only a backup.

Built for the **Wispr Flow "voice-first prototype for India"** challenge.
**Theme: Everyday access for all** (also fits Healthcare access).

---

## One-command run

From a fresh clone, with **no `.env` and no keys**:

```bash
docker compose up --build
```

Then open **http://localhost:3000** in **Chrome** (desktop or phone).

That's it. The app starts in **Free mode** and the full core flow works entirely
in the browser — no keys required.

> Use Chrome. The free speech engine uses the browser Web Speech API, which is
> best supported in Chrome. In other browsers the app still loads and you can
> type instead of speak.

---

## Free mode vs Enhanced mode

| | **Free mode** (default, no keys) | **Enhanced mode** (keys set) |
|---|---|---|
| Speech-to-text | Browser Web Speech API | OpenAI `gpt-4o-transcribe` |
| Cleanup | Rule-based (fillers, stammers, profile match + Levenshtein) | `gpt-4o-mini` using your profile phrases |
| Voice to caller | Browser `speechSynthesis` (hi-IN / en-IN) | ElevenLabs clone of **your own voice** |
| Summary | Last 2 sentences | `gpt-4o-mini` one-line summary |

**Every Enhanced step falls back to Free automatically** if a key is missing or a
call fails, with a small on-screen notice. Nothing ever crashes for want of a key.

### Adding keys (optional)

```bash
cp .env.example .env
# edit .env and fill in real values:
#   OPENAI_API_KEY=sk-...
#   ELEVENLABS_API_KEY=...
docker compose up --build
```

Keys are read **server-side only** and are never sent to the browser. We do not
use `env_file`; compose passes keys as optional environment variables that
default to empty, so the app always starts even without a `.env`.

---

## The core flow

1. **Setup** — the app asks your name and language by voice (with a Haan/Nahi
   confirm), then trains a personal speech profile from 10 everyday phrases.
   In Enhanced mode it also clones your voice from the recordings.
2. **Home** — a big mic button and contact tiles (Clinic, Bank, Beta, Delivery).
   Say *"Clinic ko call karo"*; the command itself is cleaned, then fuzzy-matched
   to a contact. If unsure it asks "Clinic ya Bank?".
3. **Call** — a simulated call split into **You** and **Caller** panels.
   - The app greets the caller: *"Namaste, main Saaf Awaaz hoon…"*
   - You speak; the turn ends after 1.5s of silence (stammers and pauses are not
     cut off). A live waveform shows your voice.
   - Your sentence is cleaned. If confidence ≥ 0.75 it is spoken to the caller
     and shown with a green tick.
   - **Numbers, dates, times, amounts and OTPs are read back to you first** for
     confirmation before anything is spoken to the caller.
   - **Low confidence (< 0.75):** two big options appear — *"Kya aapne yeh kaha?"*
     — pick by voice ("pehla"/"doosra"/"nahi") or tap. After 2 failed tries you
     get 6 quick-reply buttons and a keyboard.
   - **Caller turn:** a "Caller bolo" button transcribes the caller as large captions.
4. **End** — say *"Call khatam karo"* or tap End. A one-line summary is saved to
   call history.

### Also handled
- **Caller waiting > 4s** while you speak → caller hears *"Ek moment, woh bol rahe hain."*
- **Background noise** → *"Bahut shor hai, phone muh ke paas laiye."* (mic uses
  `noiseSuppression` + `echoCancellation`).
- **Unclear caller** → shows `[samajh nahi aaya]`, caller hears *"Kripya dobara boliye."*
- **Mixed languages kept as-is** (never translated). **Accents learned**: every
  confirmed sentence is added back to your profile.
- **No SpeechRecognition (e.g. Firefox)** → "Chrome mein kholiye" + typing fallback.
- **Mic denied** → clear instructions to allow it.

---

## Tech

- **Backend:** Node 20 + Express (TypeScript). Serves the built frontend **and**
  the API on port 3000. Key-guarded routes: `/api/status`, `/api/transcribe`,
  `/api/clean`, `/api/summarize`, `/api/tts`, `/api/clone`.
- **Frontend:** React + Vite + Tailwind. Large text (≥20px), high contrast,
  64px+ buttons, mobile-first.
- **Storage:** browser `localStorage` (name, language, speech profile, history).
  No database.
- **Build:** one multi-stage `Dockerfile` (build web → build server → runtime).

### Local development (without Docker)

```bash
# terminal 1
cd server && npm install && npm run build && npm start
# terminal 2
cd web && npm install && npm run dev   # Vite dev server on :5173, proxies /api to :3000
```

---

## Known limits

- Web Speech API quality varies by browser/device; Chrome is best. Recognition
  needs an internet connection in Chrome (Google's speech service).
- Free-mode cleanup is rule + profile based; unusual sentences far from the
  profile get a low-confidence prompt rather than a guess — by design, we never
  invent words.
- The call is **simulated on one device** (two panels) — this is a prototype of
  the speech pipeline, not a real telephony integration.
- ElevenLabs Instant Voice Clone needs a few seconds of clear audio; a noisy
  training session produces a weaker clone.

---

## Security / submission notes

- No secrets in the repo. `.gitignore` excludes `.env` and `node_modules`.
- `.env.example` has placeholders only.
- App starts and shows its main screen with **no keys and no `.env`**.
- Keys are used server-side only, never sent to the browser.
