# ScamShieldAI

A mobile app that detects scam messages, phishing links, and suspicious content using AI — built for iOS, Android, and web.

---

## What does it do?

ScamShieldAI lets you paste or photograph any suspicious message — an SMS, WhatsApp message, email, URL, or phone number — and the app tells you how dangerous it is, why, and backs it up with real-world threat database lookups.

---

## How to run it

```bash
npm install
npx expo start
```

You need `EXPO_PUBLIC_OPENROUTER_API_KEY` set in a `.env` file at the project root. The app won't work without it.

---

## Features

### 1. AI-Powered Scam Detection
The heart of the app. You paste or type a suspicious message and press Analyze. The app sends it to an AI model (`meta-llama/llama-3.1-8b-instruct` via OpenRouter) which is instructed to act as a cybersecurity expert. The AI returns:

- A **risk score** from 0–99
- A **risk level**: Safe, Moderate Risk, or High Risk
- A list of **findings** — each one explaining exactly what triggered suspicion (e.g. "Urgency language detected", "Suspicious domain", "Requests personal info")

Everything is structured JSON — the AI is forced to return valid, parseable output every time.

---

### 2. OCR — Scan a Screenshot
Instead of typing, you can pick a screenshot from your gallery. The app uses a separate AI vision model to read the text out of the image and then feeds that text into the scam analyzer. You also see exactly what text was extracted, so you know what the AI actually read.

The OCR uses a **3-model fallback chain** — if the first model fails, it tries the next one automatically:
1. Gemma 4 27B (free)
2. Gemma 4 31B (free fallback)
3. Gemini 2.5 Flash Lite (paid fallback, very cheap)

---

### 3. Live Scam Intelligence (Phase 3 — new)
After the AI gives its verdict, the app separately checks every URL found in the message against **real threat databases** in real time. This is completely separate from the AI — it provides independent, traceable evidence.

**Provider 1 — OpenPhish** (works with zero setup, zero account needed)
- OpenPhish maintains a live list of ~40,000 active phishing websites, updated every 12 hours
- The app downloads this list from the official OpenPhish GitHub mirror
- It checks every URL in your message against this list — exact URL match and domain-level match
- If found: tells you it's a confirmed phishing site with confidence score 0.90 (exact) or 0.65 (same domain, different path)
- The list is cached in memory for 12 hours so repeat scans are instant
- Works offline after the first fetch

**Provider 2 — Google Safe Browsing** (optional, needs a free Google Cloud API key)
- Google's own threat database covering malware, phishing, unwanted software, and harmful apps
- More comprehensive than OpenPhish — backed by Google's crawling infrastructure
- Free for non-commercial use
- To enable: create an API key at console.cloud.google.com (5 minutes), paste it in `.env`
- If the key is not set, this provider is silently skipped — nothing breaks

Both providers run **at the same time** (parallel), results are de-duplicated, and the most confident findings are shown first.

---

### 4. Scan History
Every analysis you run is automatically saved to your device. The History tab shows:
- Risk score and color-coded badge for each past scan
- Date and time
- A preview of what was analyzed
- You can clear all history with one tap

History is stored locally on the device using AsyncStorage — no data leaves the device for this feature.

---

### 5. Results Display
- **Score Ring**: A circular gauge showing the 0–99 risk score, color-coded (green/yellow/red)
- **Risk Badge**: A pill label — "Safe", "Moderate Risk", or "High Risk"
- **Findings List**: Each AI finding shown as a row with a colored dot and explanation
- **Extracted Text**: If you scanned an image, the raw OCR output is shown so you can verify it
- **Intelligence Panel**: The live threat database results appear below, showing which databases flagged the URL, with source links, confidence scores, and caveats

---

### 6. Design & UX
- Dark-first design (defaults to dark mode even if system is unspecified)
- Full light/dark mode support
- Works on iOS, Android, and web browsers
- Native tab bar on mobile, custom top nav bar on web
- Animated splash screen transition
- Press animations on buttons (subtle scale effect)
- Text input with character counter, focus highlight, and clear button

---

## Architecture

```
User submits message (text or image)
        │
        ▼
   [OCR — if image]          ← Vision LLM reads text from image
        │
        ▼
   [Scam Analyzer]           ← LLM classifies text, returns score + findings
        │
        ├──► Save to History  (AsyncStorage, local)
        │
        └──► [Intelligence]   ← Checks URLs against threat databases (parallel)
                 │
                 ├── OpenPhish (GitHub feed, no key needed)
                 └── Google Safe Browsing (optional, free key)
```

All API calls run on the client — there is no backend server. The app talks directly to OpenRouter (for AI) and threat database APIs from the device.

---

## Tech Stack

| What | How |
|---|---|
| Framework | Expo SDK 57 / React Native 0.86 |
| Language | TypeScript (strict mode) |
| Navigation | Expo Router (file-based) |
| AI Models | OpenRouter → Llama 3.1 8B + Gemma 4 (vision) |
| OCR | Vision LLM cascade (3 models, auto-fallback) |
| Threat DB 1 | OpenPhish community feed (GitHub mirror) |
| Threat DB 2 | Google Safe Browsing API v4 (optional) |
| Local Storage | AsyncStorage (scan history) |
| Animations | react-native-reanimated (keyframes + worklets) |
| Testing | Jest + jest-expo (24 unit tests, all passing) |
| Build | EAS (Expo Application Services) |

---

## Environment Variables

```env
# Required — get from openrouter.ai
EXPO_PUBLIC_OPENROUTER_API_KEY=your_key_here

# Optional — get from console.cloud.google.com (Safe Browsing API, free)
# If blank, only OpenPhish runs. App still works normally.
EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY=
```

---

## Tests

```bash
npm test
```

24 unit tests covering:
- Entity extraction (URLs, phones, emails from raw text)
- OpenPhish provider (exact match, domain match, no-match, timeout, feed error)
- Google Safe Browsing provider (matched, multi-threat, bad key, timeout, malformed JSON)
- Orchestrator (not_performed, matched, deduplication, unavailability, timestamps)

---

## For the Journal Paper

> ScamShieldAI is a cross-platform mobile application for real-time scam and phishing detection. It combines two complementary detection approaches:
>
> **1. AI-based content analysis** — A large language model (Llama 3.1 8B via OpenRouter) analyzes message text and returns a structured risk assessment (score 0–99, risk level, per-finding explanations). An upstream OCR layer (3-model cascade) enables analysis of screenshot images in addition to raw text.
>
> **2. Live threat intelligence** — A modular, provider-adapter service independently checks extracted URLs against real-time threat feeds. The OpenPhish community feed (updated every 12 hours, ~40,000 active phishing URLs) runs with zero configuration. Google Safe Browsing v4 is integrated as an optional second provider. Evidence is de-duplicated, confidence-ranked, and surfaced alongside the AI verdict.
>
> The two systems are intentionally independent — the AI verdict cannot be influenced by the intelligence results and vice versa — providing two distinct lines of evidence for a more trustworthy overall assessment.
>
> The app runs entirely client-side (no proprietary backend) and persists scan history locally on the device.
