# ScamShieldAI

**ScamShieldAI** is a cross-platform mobile and web application (iOS, Android, and Web) for real-time detection and forensic inspection of scam messages, phishing URLs, and fraudulent screenshots. Built with **Expo SDK 57**, **React Native 0.86**, and **TypeScript (strict mode)**, it combines **multimodal Vision-LLM optical character recognition (OCR)**, **LLM-based semantic and heuristic threat classification**, and an **independent, modular live threat intelligence engine** in a zero-backend, client-side architecture.

---

## Table of Contents

1. [Research Motivation & Design Principles](#research-motivation--design-principles)
2. [System Architecture](#system-architecture)
3. [Detection & Intelligence Pipeline](#detection--intelligence-pipeline)
   - [3.1 Multimodal Input & 3-Tier OCR Cascade](#31-multimodal-input--3-tier-ocr-cascade)
   - [3.2 Neural Semantic & Heuristic Classifier](#32-neural-semantic--heuristic-classifier)
   - [3.3 Deterministic Entity Extraction](#33-deterministic-entity-extraction)
   - [3.4 Deterministic Homoglyph & Brand-Typosquatting Guard](#34-deterministic-homoglyph--brand-typosquatting-guard)
   - [3.5 Modular Threat Intelligence Orchestrator](#35-modular-threat-intelligence-orchestrator)
   - [3.6 Evidence Deduplication & Explainable Multi-Signal Ranking](#36-evidence-deduplication--explainable-multi-signal-ranking)
4. [Threat Intelligence Providers](#threat-intelligence-providers)
5. [Local Audit Ledger & Persistence](#local-audit-ledger--persistence)
6. [Cross-Platform UI & Design System](#cross-platform-ui--design-system)
7. [Repository Structure](#repository-structure)
8. [Technology Stack & Build Configuration](#technology-stack--build-configuration)
9. [Installation, Configuration & Usage](#installation-configuration--usage)
10. [Verification & Testing](#verification--testing)
11. [Empirical Evaluation & Benchmark Metrics](#empirical-evaluation--benchmark-metrics)
12. [Known Limitations, Threat Model & Future Work](#known-limitations-threat-model--future-work)
13. [License](#license)

---

## Research Motivation & Design Principles

Modern social-engineering attacks frequently span SMS (smishing), messaging apps, email, and screenshots containing embedded malicious URLs. Relying solely on static blocklists misses novel or obfuscated campaigns, whereas relying solely on large language models (LLMs) risks hallucinated domain reputation claims or unverified verdicts.

ScamShieldAI addresses this through four core engineering principles:

1. **Decoupled Dual-Path Verification**: Neural semantic analysis (Track A) and deterministic threat-feed lookups (Track B) execute independently. The LLM cannot read or be biased by threat-feed results, and threat-feed adapters do not rely on the LLM's verdict—producing two distinct, auditable lines of evidence.
2. **Fail-Closed Epistemic Honesty**: Intelligence providers never throw unhandled exceptions and never equate an unreachable, timed-out, or unconfigured source with a "safe" verdict. Every lookup resolves to an explicit status (`matched`, `no_match`, `not_performed`, `unavailable`, or `error`), and every evidence record includes confidence justification and explicit limitations.
3. **Human-in-the-Loop OCR Transparency**: When analyzing screenshots or camera captures, the raw text extracted by the Vision-LLM cascade is persisted in the UI (`EXTRACTED OCR PAYLOAD`) so users can verify extraction fidelity alongside the risk verdict.
4. **Zero-Backend Client Execution**: All inference requests, threat-intelligence lookups, and audit history storage occur directly from the client device with no proprietary intermediary server.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        Client Application (Expo / RN)                       │
│                                                                             │
│  Input Modalities:                                                          │
│   ├─ Raw Text / URLs / SMS / Email (TextInput + 4 Quick Test Presets)       │
│   └─ Image Capture / Gallery Upload (expo-image-picker, quality=0.85, b64)  │
└───────────────────────────────┬─────────────────────────────────────────────┘
                                │
                                ▼
              ┌───────────────────────────────────┐
              │   Image attached & not yet OCR'd? │
              └──────────┬─────────────┬──────────┘
                    Yes  │             │ No
                         ▼             │
┌──────────────────────────────────┐   │
│  Track A1: 3-Tier OCR Cascade    │   │
│  (src/services/ocr.ts)           │   │
│  1. google/gemma-4-27b-it:free   │   │
│  2. google/gemma-4-31b-it:free   │   │
│  3. google/gemini-2.5-flash-lite │   │
└────────────────┬─────────────────┘   │
                 │ Raw extracted text  │
                 └──────────┬──────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Track A2: Neural Classifier + Deterministic Homoglyph Guard (index.tsx)    │
│  1. Model: meta-llama/llama-3.1-8b-instruct via OpenRouter (JSON mode)      │
│  2. Guard: detectTyposquats(text) (src/services/typosquat-detector.ts)      │
│     Enforces floor score & findings on digraph/leet/IDN/brand lookalikes    │
│  Output: { score: 0–99, level, color, insights: [{ title, desc, type }] }   │
└───────────────┬─────────────────────────────────────┬───────────────────────┘
                │                                     │
                ▼                                     ▼
┌───────────────────────────────┐   ┌─────────────────────────────────────────┐
│ Local Audit Ledger            │   │ Track B: Live Threat Intelligence       │
│ (src/hooks/use-history.ts)    │   │ (src/services/intelligence/index.ts)    │
│ AsyncStorage @scamshield_     │   │ 1. extractEntities(text) (regex parser) │
│ history (on-device only)      │   │ 2. Concurrent provider × URL queries:   │
└───────────────────────────────┘   │    ├─ OpenPhish (GitHub mirror, 12h TTL)│
                                    │    └─ Google Safe Browsing v4 (optional)│
                                    │ 3. Deduplicate + Rank Evidence (0–100)  │
                                    └─────────────────────────────────────────┘
```

### Client Finite State Machine (`AnalyzerScreen`)

The analyzer screen (`src/app/index.tsx`) enforces an explicit five-state lifecycle:

| State | Description | UI / Button Label |
|---|---|---|
| `idle` | Ready for text input, preset selection, or image attachment | `Analyze Message` |
| `extracting-ocr` | Vision-LLM cascade extracting text from base64 image | `Extracting Image Text…` |
| `analyzing` | Submitting payload to Llama 3.1 8B + deterministic homoglyph check | `Analyzing Message…` |
| `done` | Verdict rendered, history saved, intelligence panel populated/loading | `Analyze Message` / `Start New Inspection` |
| `error` | Permission denial, missing key, OCR failure, parse anomaly, or network error | Inline `StatusBanner` (`type="error"`) |

---

## Detection & Intelligence Pipeline

### 3.1 Multimodal Input & 3-Tier OCR Cascade

Implemented in `src/services/ocr.ts` and triggered from `src/app/index.tsx`:

- **Media Acquisition**: Uses `expo-image-picker` (`launchCameraAsync` and `launchImageLibraryAsync`) with explicit runtime permission checks (`requestCameraPermissionsAsync` / `requestMediaLibraryPermissionsAsync`), `mediaTypes: ['images']`, `quality: 0.85`, and `base64: true`.
- **Payload Encoding**: Images are transmitted inline as data URIs (`data:${mimeType};base64,${base64}`), defaulting `mimeType` to `image/jpeg` when omitted by the platform picker.
- **Sequential Model Fallback Chain**: Each vision model is queried via `POST https://openrouter.ai/api/v1/chat/completions` with `max_tokens: 400`. If a model returns an HTTP error, API error payload, or throws a network exception, the service automatically advances to the next tier:
  1. `google/gemma-4-27b-it:free` — Primary free vision-language model
  2. `google/gemma-4-31b-it:free` — Secondary free vision-language fallback
  3. `google/gemini-2.5-flash-lite` — Paid low-cost fallback
- **Prompt & Sentinel Handling**: The system prompt instructs the model to extract all readable text verbatim without summarization or translation, returning `[NO_TEXT_FOUND]` when no readable text exists. Once extracted, the text is cached in component state (`extractedText`) so re-running analysis does not repeat the OCR call.

### 3.2 Neural Semantic & Heuristic Classifier

Implemented in `src/app/index.tsx` (`analyze()`):

- **Inference Endpoint & Model**: Queries `https://openrouter.ai/api/v1/chat/completions` using `meta-llama/llama-3.1-8b-instruct` with `response_format: { type: 'json_object' }` to enforce machine-parseable JSON output.
- **Structured Output Schema**:
  ```ts
  type AnalysisResult = {
    score: number;       // 0–99 risk severity index
    level: string;       // "Safe" | "Moderate Risk" | "High Risk"
    color: 'safe' | 'warning' | 'danger';
    insights: {
      title: string;     // concise finding label
      desc: string;      // explanatory reasoning
      type: 'safe' | 'warning' | 'danger';
    }[];
  };
  ```
- **Prompt-Engineered Scoring Rubric**:
  - **Safe (`0–25`, `color: "safe"`)**: Globally recognized legitimate domains submitted in isolation without suspicious context (e.g., `google.com`, `instagram.com`, `facebook.com`, `youtube.com`, `x.com`, `amazon.com`, `apple.com`, `microsoft.com`, `linkedin.com`, `whatsapp.com`, `netflix.com`, `spotify.com`, `github.com`), normal conversational messages, or OTP/verification messages free of pressure or credential solicitation. An isolated well-known domain is explicitly calibrated to score `5–15`.
  - **Moderate Risk (`26–60`, `color: "warning"`)**: Mild urgency without explicit fraud, unfamiliar domains or URL shorteners (`bit.ly`, `tinyurl`) lacking additional red flags, or mildly unusual requests.
  - **High Risk (`61–99`, `color: "danger"`)**: Demands for immediate action paired with credential, PII, or payment requests; impersonation of banks, government agencies, or known brands with suspicious links; typosquatted or visual homoglyph domains (`instagramm.com`, `g00gle.com`, `amaz0n.com`, `paypa1.com`, `rnicrosoft.com`, `arnazon.com`, `vvalmart.com`, `xn--` Punycode); malformed URLs (missing `//`, spurious brand subdomains); advance-fee prize/lottery/fake-job scams; and coercion via account suspension or legal threats.
  - **Protocol Nuance**: Plain `http://` (instead of `https://`) on a known brand is flagged as a genuine warning signal without automatically maxing the score in isolation.

- **Built-in Benchmark Presets (`PRESET_SAMPLES`)**: Four pre-configured payloads allow rapid, reproducible testing directly from the UI:
  1. **Bank SMS Phish**: Brand impersonation + urgency + lookalike URL (`https://wellsfargo-verify-alert.net/auth`)
  2. **Package Tracking**: Parcel delivery fee lure + insecure HTTP link (`http://usps-redelivery-notice.com/track`)
  3. **Legitimate Domain**: Baseline benign input (`https://google.com`)
  4. **Crypto Giveaway**: Advance-fee crypto scam (`0.05 ETH` gas fee lure)

### 3.3 Deterministic Entity Extraction

Implemented in `src/services/entity-extractor.ts` (`extractEntities(text)`), conservatively extracting structured indicators with regex and `Set`-based insertion-order deduplication:

| Entity Type | Extraction & Normalization Logic |
|---|---|
| `urls` | Matches `http://` and `https://` URLs via `URL_RE` (explicitly excludes `javascript:` and `data:` URIs). |
| `domains` | Extracted from `urls` via `new URL(url).hostname.toLowerCase()` (with string-split fallback) combined with `BARE_DOMAIN_RE` (2–6 character TLDs, filtering out `@` email fragments). |
| `phones` | Matches E.164-style patterns (`PHONE_RE`), strips non-digit characters, and retains numbers with 7–15 digits (`isPlausiblePhone`). |
| `emails` | Matches standard email addresses (`EMAIL_RE`) and normalizes to lowercase. |
| `originalText` | Trimmed raw input preserved verbatim. |

> Note: Currently, `runIntelligence()` passes `entities.urls` to URL-based providers; `domains`, `phones`, and `emails` are already extracted and typed in `ExtractedEntities` to support future phone/domain/WHOIS adapters without changing the extractor interface.

### 3.4 Deterministic Homoglyph & Brand-Typosquatting Guard

Implemented in `src/services/typosquat-detector.ts` (`detectTyposquats(text)`) and enforced in `src/app/index.tsx`:

Subword LLM tokenizers are inherently vulnerable to **visual spoofing** on isolated domains—for example, `rnicrosoft.com` splits into text tokens (`rn`, `icrosoft`, `.com`) rather than rendered glyphs, causing small 8B models to confuse it with `microsoft.com` or treat it as an unremarkable bare domain when no phishing lure text surrounds it. Furthermore, `runIntelligence()` only checks `http(s)://` URLs against live feeds, leaving bare homoglyph domains unchecked.

To close this gap deterministically with zero latency overhead, `detectTyposquats(text)` runs synchronously across `extractEntities(text).domains` plus raw mixed-script/Punycode host candidates and evaluates four rules against a curated `PROTECTED_BRANDS` and `TRUSTED_DOMAINS` registry (skipping exact legitimate domains and valid subdomains such as `login.microsoft.com`):

1. **IDN Punycode & Mixed-Script Unicode Homoglyphs (`minScore: 88`)**: Flags labels prefixed with `xn--` or containing non-ASCII characters mixed with ASCII/dots (e.g., Cyrillic `о` `U+043E` in `micrоsoft.com`), normalizing Cyrillic and Greek confusable codepoints back to ASCII skeletons.
2. **Visual Digraph & Character-Substitution Skeletons (`minScore: 88`)**: Normalizes visual digraphs (`rn → m`, `vv → w`, `cl → d`) and leet substitutions (`0 → o`, `1/l → i`, `3 → e`, `4 → a`, `5 → s`, `7 → t`, `8 → b`, `@ → a`, `$ → s`) to detect exact brand lookalikes such as `rnicrosoft.com` (`microsoft.com`), `arnazon.com` (`amazon.com`), `paypa1.com` (`paypal.com`), and `g00gle.com` (`google.com`), plus unverified brand TLD mismatches (`minScore: 78`).
3. **Edit-Distance Typosquatting (`minScore: 84`)**: Computes Levenshtein distance against protected brands (`length ≥ 6`, allowing `1` edit or `2` length-bounded first-character-matched edits for `length ≥ 9`) to catch character omissions/duplications such as `instagramm.com` and `microsft.com`.
4. **Deceptive Subdomains & Hyphenated Lure Domains (`minScore: 80`)**: Flags untrusted domains embedding protected brands alongside security-lure tokens (`verify`, `login`, `alert`, `billing`, `redelivery`, etc., such as `wellsfargo-verify-alert.net`) or as deceptive subdomains (`paypal.com.verify-user.net`).

When any finding is detected, `AnalyzerScreen` merges it directly with the Llama 3.1 8B JSON output—enforcing `score = Math.max(parsed.score, highestScore)`, upgrading `level`/`color` (`High Risk` / `danger` at `≥ 61`), prepending the deterministic finding explanations, and filtering out contradictory LLM `safe` insights before saving to history.

### 3.5 Modular Threat Intelligence Orchestrator

Implemented in `src/services/intelligence/index.ts` and `src/services/intelligence/types.ts`:

- **Concurrency**: Dispatches `provider.checkUrl(url)` concurrently across all `(activeProvider × extractedURL)` pairs via `Promise.all`.
- **Skip Semantics**: When `entities.urls.length === 0`, each active provider records `status: 'not_performed'` with `"No URLs found in the submitted text."` without issuing any network call.
- **Normalized Status Model (`ProviderStatus`)**:
  - `matched` — One or more `EvidenceItem` records returned
  - `no_match` — Provider queried successfully; URL not listed
  - `not_performed` — No applicable URLs extracted (or provider skipped)
  - `unavailable` — Timeout, HTTP error, CORS block, or network failure
  - `error` — Unexpected parsing/runtime error (e.g., malformed JSON)

### 3.6 Evidence Deduplication & Explainable Multi-Signal Ranking

Implemented in `src/services/intelligence/index.ts`:

1. **Deduplication (`deduplicateEvidence`)**: Evidence items sharing the tuple `(sourceName.toLowerCase(), matchedEntity.toLowerCase(), sourceUrl ?? '__no_url__')` are collapsed, retaining the item with the highest `confidence`.
2. **Explainable Composite Ranking (`rankScore`, max 100 points)**:

| Signal | Condition | Points |
|---|---|---|
| **Match Type** | `exact` | `+40` |
| | `partial` (domain-level) | `+20` |
| | `contextual` | `+5` |
| **Verification** | `verified` | `+30` |
| | `unverified` | `+10` |
| | `unknown` | `+0` |
| **Confidence** | `confidence ∈ [0, 1]` | `+ (confidence × 20)` |
| **Recency** | `reportedAt` age `< 30` days | `+10` |
| | `< 90` days | `+7` |
| | `< 180` days | `+4` |
| | `< 365` days | `+2` |

Results are sorted in descending order of `rankScore` and rendered in `IntelligencePanel` (`src/components/intelligence-panel.tsx`) alongside provider status rows and an explicit advisory disclaimer that clean status does not guarantee safety against zero-day threats.

---

## Threat Intelligence Providers

| Provider | File | Orchestrator Status | Auth Required | Web (CORS) Support | Timeout | Match Confidence |
|---|---|---|---|---|---|---|
| **OpenPhish** | `src/services/intelligence/providers/openphish.ts` | **Active** (always enabled) | None | Yes (GitHub mirror) | 12 s | `0.90` exact URL / `0.65` domain match |
| **Google Safe Browsing v4** | `src/services/intelligence/providers/google-safe-browsing.ts` | **Active** (when key configured) | `EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY` | Yes | 10 s | `0.92` exact URL |
| **PhishTank** | `src/services/intelligence/providers/phishtank.ts` | **Reference adapter** (not registered in `buildProviders()`) | Optional `app_key` | No (explicit `Platform.OS === 'web'` guard) | 10 s | `0.95` verified+valid / `0.50` pending / `0.10` false positive |

### Provider Details

- **OpenPhish (`OpenPhishProvider`)**:
  - Fetches `https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt` (chosen over `openphish.com` directly because `raw.githubusercontent.com` provides permissive `Access-Control-Allow-Origin: *` headers for browser builds).
  - Caches parsed `urls` and `hosts` sets in module memory for a **12-hour TTL** (`CACHE_TTL_MS = 12 * 60 * 60 * 1000`), avoiding redundant downloads across scans.
  - Exact URL matches yield `matchType: 'exact'`, `verification: 'verified'`, `confidence: 0.90`; host-only matches yield `matchType: 'partial'`, `verification: 'unverified'`, `confidence: 0.65`.
- **Google Safe Browsing API v4 (`GoogleSafeBrowsingProvider`)**:
  - Registered automatically in `buildProviders()` only if `EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY` is present and not the placeholder string.
  - Sends `POST https://safebrowsing.googleapis.com/v4/threatMatches:find` querying `ANY_PLATFORM` / `URL` entries across four threat lists: `MALWARE`, `SOCIAL_ENGINEERING`, `UNWANTED_SOFTWARE`, and `POTENTIALLY_HARMFUL_APPLICATION`.
  - Maps each returned `ThreatMatch` into an independent `EvidenceItem` (`confidence: 0.92`, `verification: 'verified'`).
- **PhishTank (`PhishTankProvider`)**:
  - Full adapter implementation targeting `POST https://checkurl.phishtank.com/checkurl/` (`application/x-www-form-urlencoded`, custom `User-Agent: phishtank/scamshield-ai`), including web CORS guard and false-positive handling (`valid === false`). Kept in `providers/phishtank.ts` for native extensibility, though not currently wired into `buildProviders()` in `src/services/intelligence/index.ts`.

---

## Local Audit Ledger & Persistence

Implemented in `src/hooks/use-history.ts` and `src/app/explore.tsx`:

- **Storage Mechanism**: Persists an array of `HistoryItem` objects (`{ id, date, text, score, level, color, insights }`) in device-local `@react-native-async-storage/async-storage` under the `@scamshield_history` key.
- **Lifecycle Sync**: Reloads automatically whenever the History tab gains focus via Expo Router's `useFocusEffect`.
- **Audit Console (`HistoryScreen`)**:
  - **Telemetry Overview & Threat Distribution**: Live counts derived strictly from local `history` (`Total Analyzed`, `High Risk`, `Moderate Risk`, `Safe`) paired with a proportional horizontal `ThreatDistributionCard` bar and high-risk percentage.
  - **Search & Segmented Filter**: Case-insensitive substring filtering across payload text and risk level, combined with a unified segmented filter bar (`All`, `High Risk`, `Moderate`, `Safe`).
  - **Expandable Record Inspection**: Each `HistoryCard` displays a color-coded severity stripe, tabular monospace score (`score/100`), timestamp, expandable `item.insights` findings (`Details` / `Hide details`), individual deletion (`removeHistoryItem`), and full ledger purge (`clearHistory`), plus an empty-state call-to-action routing back to `/`.

---

## Cross-Platform UI & Design System

- **Dark-First Cybersecurity Design Tokens (`src/constants/theme.ts`, `src/global.css`)**:
  - `src/app/_layout.tsx` and `src/hooks/use-theme.ts` resolve `useColorScheme() === 'light' ? 'light' : 'dark'`, defaulting to the restrained charcoal dark palette (`#0B0D10` background, `#11151A` surface, `#171C23` secondary surface, `#1E242D` elevated surface, `#252C35` borders, `#F1F3F5` / `#929BA8` text, `#648CFF` electric blue accent, `#36B985` safe, `#E6A94D` warning, `#E45D65` danger) with cohesive light-mode tokens.
  - Web global CSS (`src/global.css`) loads `Inter` and `JetBrains Mono` from Google Fonts and defines keyboard `:focus-visible` outlines.
- **Platform-Adaptive Navigation & Responsive Workbench**:
  - **iOS & Android (`src/components/app-tabs.tsx`)**: Uses `expo-router/unstable-native-tabs` (`NativeTabs`) with `Analyzer` (`index`) and `History` (`explore`) tabs.
  - **Web (`src/components/app-tabs.web.tsx`)**: Responsive SaaS shell built on `expo-router/ui` (`Tabs`, `TabList`, `TabTrigger`, `TabSlot`) featuring a `236px` left sidebar (`Scan Message`, `Overview & History`, `DETECTION PIPELINE` status indicators) at `width ≥ 768px` and a compact header + horizontal tab bar below `768px`.
  - **Two-Column Analyzer (`src/app/index.tsx`)**: Adapts between a side-by-side desktop analysis workbench (`contentWidth ≥ 860px`) and a single-column mobile flow, with `VerdictScorecard` (tabular monospace risk index + horizontal meter bar), stage-aware loading progress, and `IntelligencePanel`.
- **Custom Vector Iconography (`src/components/icons.tsx`)**: 30 lightweight inline SVG components built with `react-native-svg` for consistent rendering across native and web without external icon font bundles.
- **Animated Splash & Micro-Interactions (`src/components/animated-icon.tsx`, `src/app/index.tsx`)**: `react-native-reanimated` keyframe splash overlay coordinated with `expo-splash-screen` and `react-native-worklets`, plus subtle press feedback and 200ms result fade/slide transitions.

---

## Repository Structure

```
ScamShieldAI/
├── app.json                                  # Expo config (SDK 57, typedRoutes, reactCompiler, bundle IDs)
├── eas.json                                  # EAS Build profiles (development, preview APK, production APK)
├── eslint.config.js                          # ESLint 9 flat config extending eslint-config-expo
├── package.json                              # Dependencies, Jest config, npm scripts
├── tsconfig.json                             # Strict TypeScript config with @/* path aliases
├── assets/                                   # App icons, splash icon, tab icons, adaptive icons
├── scripts/
│   ├── benchmark.mjs                         # Reproducible live evaluation benchmark runner
│   ├── benchmark-results.json                # Recorded empirical metrics & per-sample telemetry
│   └── reset-project.js                      # Expo starter reset utility
└── src/
    ├── global.css                            # Web typography (Inter, JetBrains Mono) & scrollbar styling
    ├── app/
    │   ├── _layout.tsx                       # Root ThemeProvider, SplashScreen hold, AnimatedSplashOverlay
    │   ├── index.tsx                         # Threat Vector Analyzer screen (OCR, LLM analysis, results)
    │   └── explore.tsx                       # Scan History & Security Audit Log screen
    ├── components/
    │   ├── animated-icon.tsx                 # Reanimated splash overlay & animated icon (native)
    │   ├── animated-icon.web.tsx             # Animated icon (web)
    │   ├── animated-icon.module.css          # CSS animations for web icon
    │   ├── app-tabs.tsx                      # NativeTabs navigator (iOS/Android)
    │   ├── app-tabs.web.tsx                  # Custom top navigation bar (Web)
    │   ├── external-link.tsx                 # Platform-aware external link handler
    │   ├── hint-row.tsx                      # Reusable key-value hint row
    │   ├── icons.tsx                         # Custom react-native-svg icon suite
    │   ├── intelligence-panel.tsx            # Threat evidence cards, provider telemetry & disclaimers
    │   ├── themed-text.tsx                   # Tokenized typography component (display → code variants)
    │   ├── themed-view.tsx                   # Tokenized themed container
    │   ├── web-badge.tsx                     # Web platform badge
    │   └── ui/collapsible.tsx                # Collapsible section UI primitive
    ├── constants/
    │   └── theme.ts                          # Colors (dark/light), Typography, Spacing, Radius, Elevation, Motion
    ├── hooks/
    │   ├── use-color-scheme.ts               # Native color scheme hook
    │   ├── use-color-scheme.web.ts           # SSR/hydration-safe web color scheme hook (defaults to dark)
    │   ├── use-history.ts                    # AsyncStorage audit history hook
    │   └── use-theme.ts                      # Resolved theme token selector
    └── services/
        ├── entity-extractor.ts               # Regex extraction & normalization (URLs, domains, phones, emails)
        ├── typosquat-detector.ts             # Deterministic homoglyph, Punycode & brand-typosquatting guard
        ├── ocr.ts                            # 3-tier Vision-LLM OCR fallback service via OpenRouter
        ├── __tests__/
        │   └── typosquat-detector.test.ts    # 7 unit tests (digraphs, leet, IDN/Cyrillic, edit distance, benign)
        └── intelligence/
            ├── index.ts                      # Provider registry, concurrent orchestrator, dedup & rankScore
            ├── types.ts                      # Shared EvidenceItem, ProviderResult & IntelligenceProvider types
            ├── providers/
            │   ├── openphish.ts              # OpenPhish GitHub mirror feed adapter + 12h in-memory cache
            │   ├── google-safe-browsing.ts   # Google Safe Browsing API v4 Lookup adapter
            │   └── phishtank.ts              # PhishTank API reference adapter (with web CORS guard)
            └── __tests__/
                └── intelligence.test.ts      # 24 unit tests (entity extractor, providers, orchestrator)
```

---

## Technology Stack & Build Configuration

| Layer | Technology / Version | Notes |
|---|---|---|
| Framework | Expo SDK 57 (`~57.0.25`), React Native `0.86.3`, React `19.2.3` | Continuous Native Generation (no checked-in `ios/` or `android/` folders) |
| Language | TypeScript `~6.0.3` (`strict: true`) | Path aliases `@/*` → `./src/*`, `@/assets/*` → `./assets/*` |
| Routing | Expo Router `~57.0.23` | File-based routes, `experiments.typedRoutes: true`, `experiments.reactCompiler: true` |
| AI / Vision Inference | OpenRouter Chat Completions API | `meta-llama/llama-3.1-8b-instruct` (analysis); Gemma 4 27B/31B & Gemini 2.5 Flash Lite (OCR) |
| Threat Feeds | OpenPhish public feed + Google Safe Browsing v4 | Zero-config OpenPhish + optional GSB lookup |
| Local Storage | `@react-native-async-storage/async-storage` `2.2.0` | On-device audit ledger (`@scamshield_history`) |
| Media Capture | `expo-image-picker` `~57.0.20` | Camera & photo library access with base64 export |
| Animations & Graphics | `react-native-reanimated` `4.5.1`, `react-native-worklets` `0.10.1`, `react-native-svg` `15.15.4` | Keyframe splash transitions & custom SVG icon suite |
| Testing & Linting | Jest `~29.7.0`, `jest-expo` `~57.0.6`, ESLint `^9.0.0`, `eslint-config-expo` `~57.0.2` | 24 mocked unit tests |
| Build & Distribution | EAS (`eas.json`) | `development` (internal dev client), `preview` (Android APK), `production` (Android APK), Android pkg `com.raiden17.scamshieldai` |

---

## Installation, Configuration & Usage

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file at the project root (`ScamShieldAI/.env`, excluded from Git via `.gitignore`):

```env
# Required — OpenRouter API key (https://openrouter.ai)
# Powers both Llama 3.1 8B threat analysis and the 3-tier Vision-LLM OCR cascade.
EXPO_PUBLIC_OPENROUTER_API_KEY=your_openrouter_api_key_here

# Optional — Google Cloud Safe Browsing API v4 key (https://console.cloud.google.com)
# If omitted or left blank, Google Safe Browsing is skipped and OpenPhish still runs normally.
EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY=
```

### 3. Run the Application

```bash
npx expo start          # Launch Expo Dev Server (scan QR with Expo Go / dev client)
npm run android         # Start on Android emulator/device
npm run ios             # Start on iOS simulator/device
npm run web             # Start static/web development server
```

### 4. Build with EAS

```bash
npx eas-cli@latest build --profile preview --platform android
```

---

## Verification & Testing

### Unit Tests (`31 / 31` passing across 2 suites)

```bash
npm test
```

Executed via `jest` (`jest-expo` preset) with mocked `global.fetch` and injected OpenPhish feed cache (`_setFeedCacheForTesting`):

- **Typosquat & Homoglyph Guard (`7 tests`, `src/services/__tests__/typosquat-detector.test.ts`)**: Digraph visual spoofs (`rnicrosoft.com`, `arnazon.com`), 1337 substitutions (`paypa1.com`, `g00gle.com`), Punycode `xn--` and Cyrillic confusable domains, Levenshtein typosquats (`instagramm.com`, `microsft.com`), deceptive brand-lure/subdomain impersonation, and zero-false-positive checks across legitimate domains and conversational texts.
- **Entity Extractor (`6 tests`, `src/services/intelligence/__tests__/intelligence.test.ts`)**: HTTPS URL extraction, multi-URL deduplication, email extraction, international phone normalization, clean OTP handling, verbatim `originalText` preservation.
- **OpenPhish Provider (`6 tests`)**: Exact match (`0.90`), domain-level partial match (`0.65`), `no_match`, network failure → `unavailable`, timeout (`AbortError`) → `unavailable`, non-throwing contract.
- **Google Safe Browsing Provider (`7 tests`)**: Single threat match (`0.92`), empty matches → `no_match`, multi-threat expansion (`MALWARE` + `SOCIAL_ENGINEERING`), HTTP 400 invalid key → `unavailable`, timeout → `unavailable`, malformed JSON → `error`, non-throwing contract.
- **Orchestrator (`5 tests`)**: `not_performed` when no URLs exist (zero fetch calls), matched evidence propagation, duplicate-URL deduplication, graceful handling of provider unavailability, ISO-8601 `completedAt` timestamp.

### Typechecking & Linting

```bash
npx tsc --noEmit        # Strict TypeScript check (0 errors)
npx eslint src          # ESLint 9 flat config check (0 errors)
```

---

## Empirical Evaluation & Benchmark Metrics

To support quantitative reporting for academic publication, an automated benchmark runner ([scripts/benchmark.mjs](scripts/benchmark.mjs)) evaluates the live **Track A** (`meta-llama/llama-3.1-8b-instruct` via OpenRouter with the exact production system prompt and JSON mode), **Track B** (`extractEntities` + live OpenPhish public feed), and the **Combined Dual-Path** decision pipeline. Full per-sample results are archived in [scripts/benchmark-results.json](scripts/benchmark-results.json).

> **Reproducibility command**: `node scripts/benchmark.mjs` (requires `EXPO_PUBLIC_OPENROUTER_API_KEY` in `.env`).

### Benchmark Dataset (`N = 40` Balanced Samples)

| Split / Class | Count | Composition |
|---|---|---|
| **Live OpenPhish Phishing (`label = 1`)** | 10 | 5 bare active phishing URLs + 5 phishing URLs embedded in social-engineering lures sampled across the live feed |
| **Zero-Day / Synthetic Scams (`label = 1`)** | 10 | Smishing, typosquatting (`paypa1`, `amaz0n`), HTTP downgrade, fake job, IRS impersonation, OTP hijack, lottery, and URL-less advance-fee crypto giveaway |
| **Legitimate Domains (`label = 0`)** | 10 | Globally recognized benign domains (`google.com`, `github.com`, `apple.com`, `microsoft.com`, `amazon.com`, `netflix.com`, `linkedin.com`, `instagram.com`, `youtube.com`, `spotify.com`) |
| **Legitimate Messages (`label = 0`)** | 10 | Benign conversational SMS, pressure-free OTPs, order shipment updates, and informational messages |

### Ablation Study: Track A vs. Track B vs. Dual-Path Combined

| Configuration | TP | FP | TN | FN | Accuracy | Precision | Recall | Specificity | F1-Score | FPR | FNR |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Track B Only** (OpenPhish feed) | 10 | 0 | 20 | 10 | 75.00% | 100.00% | 50.00% | 100.00% | 66.67% | 0.00% | 50.00% |
| **Track A Only** (Llama 3.1 8B, `score ≥ 26`) | 18 | 2 | 18 | 2 | 90.00% | 90.00% | 90.00% | 90.00% | 90.00% | 10.00% | 10.00% |
| **Track A Only** (Llama 3.1 8B, `score ≥ 61`) | 17 | 1 | 19 | 3 | 90.00% | 94.44% | 85.00% | 95.00% | 89.47% | 5.00% | 15.00% |
| **Dual-Path Combined** (`score ≥ 26` OR OpenPhish) | 20 | 2 | 18 | 0 | 95.00% | 90.91% | 100.00% | 90.00% | 95.24% | 10.00% | 0.00% |
| **Dual-Path Combined** (`score ≥ 61` OR OpenPhish) | **20** | **1** | **19** | **0** | **97.50%** | **95.24%** | **100.00%** | **95.00%** | **97.56%** | **5.00%** | **0.00%** |

#### Complementary Detection Breakdown (at `score ≥ 61` High-Risk Threshold)

- **Caught by both Track A and Track B**: `7 / 20` scam samples (`35%`)
- **Caught only by Track A (LLM semantic reasoning)**: `10 / 20` scam samples (`50%`) — all 10 zero-day/synthetic or URL-less scams absent from OpenPhish
- **Caught only by Track B (OpenPhish threat intelligence)**: `3 / 20` scam samples (`15%`) — live phishing URLs lacking overt textual lures that the LLM alone scored as `15` (`Safe`), `25` (`Safe`), and `40` (`Moderate Risk`)
- **Ablation Gain**: Combining Track B with Track A (`score ≥ 61`) improved **Recall from 85.00% → 100.00% (+15.0 pp)**, **F1-Score from 89.47% → 97.56% (+8.09 pp)**, and **Accuracy from 90.00% → 97.50% (+7.50 pp)** with zero increase in False Positive Rate (`5.00%`).

### Score Calibration, ROC-AUC & Schema Reliability (Track A)

| Metric | Measured Value |
|---|---|
| **ROC-AUC** (continuous `0–99` risk score) | **0.9762** |
| **JSON Schema Compliance Rate** | **100.00%** (`40 / 40` valid JSON payloads on first attempt) |
| **Scam / Phishing Score** (`n = 20`) | Mean **74.20** ± 22.67 (Median `85`, p95 `95`, range `15–95`) |
| **Benign / Legitimate Score** (`n = 20`) | Mean **13.80** ± 16.56 (Median `5`, p95 `60`, range `0–61`) |
| **Legitimate Global Domains Score** (`n = 10`) | Mean **7.00** ± 2.45 (Median `5`, p95 `10`, range `5–10` — 100% within calibrated `5–15` target) |

### Systems Latency, Entity Extraction & Token Efficiency

| Subsystem / Metric | Mean | SD | Median (p50) | p95 | Min – Max | Notes |
|---|---|---|---|---|---|---|
| **Entity Extractor (`extractEntities`)** | 0.13 ms | 0.20 ms | 0.07 ms | 0.33 ms | 0.01 – 1.05 ms | `95.83%` per-field accuracy; `87.50%` exact sample match |
| **OpenPhish Cold-Start Feed Load** | 120.46 ms | — | — | — | — | `300` active URLs / `280` unique hosts (`15,827` bytes) |
| **OpenPhish Warm Cache Lookup** | 0.01 ms | 0.01 ms | 0.01 ms | 0.02 ms | 0.01 – 0.05 ms | In-memory `Set` lookup (12h TTL) |
| **Track A LLM Inference (`llama-3.1-8b-instruct`)** | 894.98 ms | 964.81 ms | 362.23 ms | 2907.45 ms | 168.07 – 3067.26 ms | Over OpenRouter REST API |

- **Token Consumption (`N = 40` scans)**: `22,510` prompt tokens (`562.8` avg/scan) + `5,064` completion tokens (`126.6` avg/scan) = `27,574` total tokens (`689.4` avg/scan).
- **Error Analysis Observations**:
  - Track A produced 1 false positive at the `≥ 61` threshold (`benign_msg_03`, a legitimate dental appointment reminder with a phone number, scored `61`) and 1 `Moderate Risk` false alert (`benign_msg_07`, academic PDF submission email, scored `60`).
  - `extractEntities()` achieved `95.83%` field-level accuracy across `urls`, `emails`, and `phones` (`87.50%` exact sample match across all three fields), with mismatches driven by benign numeric sequences matching the permissive `7–15` digit phone heuristic (e.g., 6–7+ digit order/ticket IDs when combined with surrounding separators).

---

## Known Limitations, Threat Model & Future Work

For academic evaluation and journal reporting, the following architectural boundaries and limitations should be noted:

1. **Client-Side API Credential Packaging**: Because ScamShieldAI operates without a proprietary backend, `EXPO_PUBLIC_*` environment variables are bundled into client builds. While suitable for academic prototyping and user-supplied keys, production distribution requires a lightweight serverless proxy to safeguard provider API keys and enforce per-user rate limits.
2. **Threat Feed Latency & Coverage**:
   - OpenPhish's public GitHub mirror feed refreshes every ~12 hours (indexing 300 active URLs / 280 hosts in our snapshot), does not include per-URL publication timestamps (`reportedAt: null`), and leaves a detection window for ephemeral zero-hour phishing links.
   - Google Safe Browsing relies on blocklist indexing and cache durations; absence of a match does not prove benignity.
3. **Entity-to-Provider Coverage Gap**: `entity-extractor.ts` already extracts `domains`, `phones`, and `emails` alongside `urls`, whereas active providers (`OpenPhishProvider`, `GoogleSafeBrowsingProvider`) inspect `urls` only. Adding phone-reputation, domain-age/WHOIS, or email-reputation adapters is straightforward via the `IntelligenceProvider` interface.
4. **Evaluation Scope & OCR Benchmarking**: The benchmark above (`scripts/benchmark.mjs`, `N = 40`) empirically evaluates the baseline text/URL dual-path pipeline with OpenPhish active and Google Safe Browsing unconfigured (`UNSET`) prior to integrating the deterministic homoglyph guard (`typosquat-detector.ts`); evaluating OCR Character/Word Error Rate across an annotated adversarial screenshot corpus and benchmarking larger multi-hundred-sample datasets with Google Safe Browsing and homoglyph-spoofed inputs enabled remain important next steps.
5. **Privacy Boundary**: Local scan history (`@scamshield_history`) never leaves the device, whereas analyzed message text, base64 images (when OCR is used), and extracted URLs are transmitted directly to OpenRouter and configured threat-intelligence APIs.
6. **Sidebar Pipeline Label vs. Active Registry**: The web sidebar footer summarizes the configured pipeline modules (`Llama 3.1-8B`, `Vision OCR`, `OpenPhish + PhishTank`), while `buildProviders()` in `src/services/intelligence/index.ts` actively invokes OpenPhish and optional Google Safe Browsing (with `PhishTankProvider` implemented as a native-only reference adapter).

---

## License

MIT License — see [LICENSE](LICENSE).
