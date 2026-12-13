# Saaf Awaaz — साफ़ आवाज़

**Speak your way. The other person hears you clearly.**

Saaf Awaaz helps people who stammer, or whose speech is hard to understand, talk
on the phone. You speak, the app removes the stammer without changing your words,
you listen to the line, and on **Send** the other person hears it in a clear AI
voice or in a copy of **your own voice**. Only the speaker needs the app.

Built for the **Wispr Flow "voice-first prototype for India"** challenge.
Theme: everyday access for all. Languages: **Hindi, English, Hinglish**.

---

## Today and next

| Stage | Works today | Tech/Planned |
|---|---|---|
| Speech to text | Browser Web Speech API (Chrome) | **Wispr Flow** |
| Stammer filtering | Groq, then Gemini, then built-in rules | **A lightweight LLM on the user's own device**, so what they say is not sent to a cloud model |
| Text to speech | Fish Audio (your voice) or the Mac's system voice (AI voice) | Sarvam AI, Fish Audio or **our own trained model** |
| Calling | 6-digit code call, or a real phone call through Twilio from a laptop | Hosted service with user accounts |

Wispr Flow - API keys, the on-device model -  Qwen 2.5 / Qwen 3 (0.5B–1.5B), Gemma 3 (1B), Llama 3.2 (1B) and our own voice model should be used on prod for ideal results on production

---

## Architecture

### Today

```mermaid
flowchart LR
  subgraph Device["Speaker's laptop"]
    Mic[Microphone] --> STT[Speech to text<br/>Web Speech API]
    UI[React app] --- STT
    API[Express server<br/>localhost:3000]
    UI <--> API
  end
  API --> LLM[Cleanup<br/>Groq → Gemini]
  API --> TTS[Voice<br/>Fish Audio / system voice]
  UI <-- WebRTC --> Guest[Listener's browser<br/>joins with a code]
  API <-- media stream --> Tunnel[ngrok] <--> Twilio[Twilio] <--> Phone[Any phone]
```

### Target

```mermaid
flowchart LR
  subgraph Device["Speaker's device: the words stay here until filtered"]
    Mic[Microphone] --> STT[Speech to text<br/>Wispr Flow]
    STT --> LLM[Lightweight local LLM<br/>stammer filter]
    LLM --> Review[Listen, then Send]
  end
  Review --> TTS[Voice<br/>Sarvam / Fish / own model]
  TTS --> Call[Phone or code call]
  Call --> Other[Other person]
```

The local model keeps the **filtering** private. Speech to text and voice are
private only if the services chosen for them run on the device too.

---

## Flow

### 1. Onboarding

1. Choose a language. The whole app then uses only that language.
2. A three-slide introduction, then say your name.
3. Read **3 sentences** aloud. You can listen to each first.
4. Tick the consent box and tap **Create my voice**. The three recordings go to
   Fish Audio, which returns a private voice. You can skip this and use the AI voice.

### 2. A call, turn by turn

```mermaid
sequenceDiagram
  participant S as Speaker
  participant A as App
  participant L as Cleanup model
  participant V as Voice
  participant O as Other person
  A->>O: Greeting: a voice assistant is speaking for the caller
  S->>A: Speaks, with stammer
  A->>A: Speech to text
  A->>L: Raw sentence
  L-->>A: Same words, stammer removed
  A->>V: Render the line
  V-->>S: Plays it to the speaker first
  S->>A: Send (or Replay, or Say again)
  A->>O: The same audio
  O-->>S: Replies in their own voice
```

Example: `I w-w-want to see the the d-d-doctor tomorrow at um 5 pm`
becomes `I want to see the doctor tomorrow at 5 pm`.

### 3. Two ways to call

- **Call with a code:** the speaker shares a 6-digit code or link. The listener
  opens it in any browser, sees large captions, hears the voice and can reply.
- **Call a phone number:** the laptop places a real call through Twilio. The other
  person just answers their phone.

### Controls during a call

- **AI voice / My voice:** which voice the other person hears.
- **Live mic:** skip filtering and let your own voice through.
- **Live / Careful** (Settings): speak faithfully, or confirm and suggest first.
- **Listen before sending** (Settings): on by default.
- **Pause length** (Settings): how long to wait, or finish only when you tap.

### If something fails

| Fails | Falls back to |
|---|---|
| Groq | Gemini, then built-in rules |
| Fish Audio | AI voice, with a notice |
| System voice (not a Mac) | Browser voice, for code calls only |

---

## Run it on a laptop

Needs Node 20+, Google Chrome, and macOS for the AI voice on phone calls.

```bash
cp .env.example .env       # fill in the keys you have

# terminal 1
cd server && npm install && npm run build && npm start

# terminal 2
cd web && npm install && npm run dev
```

Open **http://localhost:5173**. Use headphones during calls. Restart the server
after changing `.env`.

| Feature | Needs |
|---|---|
| App and code call | Nothing (rule-based cleanup, system or browser voice) |
| Better stammer filtering | `GROQ_API_KEY` and/or `GEMINI_API_KEY` |
| My voice | `FISH_API_KEY` with text-to-speech and voice-model write access |
| Phone calls | Twilio account and number, plus [ngrok](https://ngrok.com) |

### Phone call setup

1. Put `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_NUMBER` in `.env`.
2. In Twilio, allow your destination country under Voice → Geographic Permissions.
3. A trial account can call only verified numbers and plays a trial message first.
4. Install ngrok and run `ngrok config add-authtoken <your-token>`.
5. In the app, tap **Call a phone number** and include the country code.

---

## Where data goes today

| Data | Goes to |
|---|---|
| Your speech | Chrome's speech service (for speech to text) |
| Recognised text | Groq, or Gemini as backup |
| Line to be spoken in your voice | Fish Audio |
| Three onboarding recordings | Stored in your browser and sent to Fish Audio with consent. **Delete** removes both |
| Call audio | Twilio and ngrok (phone calls), or directly between the two browsers (code calls) |
| Name, settings, history | Your browser only |

API keys stay on the server and `.env` is not committed. Requests that place
calls or create and use your voice are accepted only from the laptop itself.
Check each provider's data terms before using this with real users.

---

## Tech

- **Web:** React, TypeScript, Vite, Tailwind, PeerJS.
- **Server:** Node, Express, TypeScript, `ws`.
- **Storage:** `localStorage` and IndexedDB. No database.

## Status and limits

- Cleanup was tested with typed stammered sentences, not yet with recordings of
  people who stammer. If speech to text mishears, cleanup cannot recover it.
- A cleanup model may remove a repeat you meant. That is why you listen first.
- My voice was tested with computer-generated speech; it still needs testing with
  real voices and over a phone line.
- Phone calls run from a laptop only. There is no login, so do not expose the
  server publicly.
- The direct speech-to-speech mode is switched off.
- The Docker files predate these features and are not maintained.
