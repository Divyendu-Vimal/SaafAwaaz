# Saaf Awaaz — Pitch deck (slide text)

Plain text for a PDF deck. Judges read words, not pictures. One block = one slide.

---

## Slide 1 — Problem & solution

**The problem**
Millions of people in India cannot be understood on a phone call. After a stroke,
or living with cerebral palsy, Parkinson's, or a severe stammer, their speech is
slurred, slow or broken. The person on the other end — a clinic, a bank, a
delivery agent, even family — mishears or hangs up. A basic phone call, the way
most of India gets things done, becomes a wall.

**The solution: Saaf Awaaz ("clear voice")**
You speak in your own way. Saaf Awaaz removes the stammers and fillers, snaps the
sentence to what you meant using your personal speech profile, and **re-speaks it
clearly to the caller** — in a neutral voice, or in Enhanced mode, in a clone of
your own voice. The whole task is done by voice; tapping is only a backup.

One line: **Broken speech in, one clear sentence out — on a normal phone call.**

---

## Slide 2 — Who it's for, and how many

- **2011 Census of India: 19,98,692 people** recorded with a speech disability.
- Plus large, growing groups the census category doesn't fully capture:
  - **Stroke survivors** — a leading cause of acquired speech difficulty (aphasia/dysarthria).
  - **People with Parkinson's disease** — speech becomes soft and slurred over time.
  - **People who stammer** — estimated at ~1% of the population.
- These are **adults across India, often older**, who speak **Hindi, English or
  Hinglish** with regional accents — exactly the users Saaf Awaaz is built for.

**Why now / why nothing fits today**
Google's **Project Relate** (the closest effort) is **English-only and not
accepting new users**. There is no accessible, India-first, Hindi/Hinglish tool
that works on an ordinary phone, for free, today. Saaf Awaaz is that tool.

---

## Slide 3 — What it depends on, and what if that breaks

**Dependencies**
- **Web Speech API** (browser) — free speech-to-text and text-to-speech.
- **OpenAI** — `gpt-4o-transcribe` (STT) and `gpt-4o-mini` (cleanup, summary).
- **ElevenLabs** — Instant Voice Clone + text-to-speech in the user's own voice.

**What if they get costly or stop working — the key design choice**
Saaf Awaaz is built **free-first**. The default **Free mode needs no keys at all**
and does the whole job in the browser with rule-based cleanup and the user's
speech profile. Enhanced mode layers paid AI on top, and **every Enhanced step
falls back to Free automatically** if a key is missing or a call fails — the user
just sees a small notice, never a crash.

Providers are **swappable**: the cleanup, STT and voice steps are isolated behind
server endpoints, so OpenAI/ElevenLabs can be replaced with **open-source Whisper**
(self-hosted STT), **Sarvam AI** (India-focused Indic models), or on-device
engines without touching the UI. No single vendor can switch us off.

---

## Slide 4 — Launch plan

**Distribution: go where these users already are**
- Pilot with **speech-language therapists**, who prescribe tools to clients.
- Partner with **stroke rehabilitation centres** for warm, supervised onboarding.
- Work with **stammering support groups** (e.g. TISA-style communities) for reach
  and trust.

**Why this works**
- Zero install friction: it's a web app, opens in Chrome on any phone, **free by
  default** — a therapist can hand it to a client in one session.
- The 10-phrase setup doubles as a therapy-friendly calibration ritual.

**Goal: 500 active users in 3 months**, via 8–10 partner clinics/groups, each
onboarding a small cohort, with therapists as the feedback loop that tunes the
cleanup and phrase sets for Indian speech patterns.

**The vision:** a phone call should never be the reason someone goes unheard.
