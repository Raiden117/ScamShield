/**
 * ScamShieldAI — Reproducible Empirical Evaluation Benchmark
 *
 * Evaluates Track A (Llama 3.1 8B via OpenRouter), Track B (Entity Extractor +
 * OpenPhish live feed), and the combined Dual-Path architecture on a 40-sample
 * labeled benchmark dataset (20 scam/phishing + 20 legitimate/benign).
 *
 * Usage:
 *   node scripts/benchmark.mjs
 *
 * Outputs:
 *   scripts/benchmark-results.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractEntities } from '../src/services/entity-extractor.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// ─── Load .env ────────────────────────────────────────────────────────────────

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv(path.join(ROOT_DIR, '.env'));

const OPENROUTER_API_KEY = process.env.EXPO_PUBLIC_OPENROUTER_API_KEY;
if (!OPENROUTER_API_KEY || OPENROUTER_API_KEY === 'your_openrouter_api_key_here') {
  console.error('Error: EXPO_PUBLIC_OPENROUTER_API_KEY must be set in .env');
  process.exit(1);
}

// ─── Exact System Prompt from src/app/index.tsx ──────────────────────────────

const ANALYZER_MODEL = 'meta-llama/llama-3.1-8b-instruct';
const SYSTEM_PROMPT = `You are a cybersecurity expert analyzing messages for scams, phishing, and fraud.

Analyze the submitted text and return a JSON object with this exact structure:
{
  "score": <number 0-99 representing risk severity>,
  "level": <"Safe", "Moderate Risk", or "High Risk">,
  "color": <"safe", "warning", or "danger">,
  "insights": [
    {
      "title": <brief finding title>,
      "desc": <explanation>,
      "type": <"safe", "warning", or "danger">
    }
  ]
}

SCORING RULES — follow these strictly:

Safe (score 0-25, color "safe"):
- Well-known globally recognised legitimate domains submitted alone with no suspicious context: google.com, instagram.com, facebook.com, youtube.com, twitter.com, x.com, amazon.com, apple.com, microsoft.com, linkedin.com, whatsapp.com, netflix.com, spotify.com, github.com, etc.
- Normal conversational messages with no suspicious elements
- OTPs or verification codes without pressure or requests for personal info

Moderate Risk (score 26-60, color "warning"):
- Messages with some urgency but no clear fraud attempt
- Unknown or unfamiliar domains or shortened URLs (bit.ly, tinyurl) with no other red flags
- Slightly unusual requests that could still be legitimate

High Risk (score 61-99, color "danger"):
- Messages demanding immediate action AND requesting personal info, credentials, or payment
- Impersonation of banks, government bodies, or known brands with suspicious links
- Typosquatted domains (instagramm.com, g00gle.com, amaz0n.com, paypa1.com)
- Malformed URLs (missing //, random subdomains on well-known brands)
- Prize, lottery, inheritance scams or fake job offers asking for upfront payment
- Threats of account suspension or legal action to force action

CRITICAL RULES:
- A legitimate well-known domain like instagram.com or google.com submitted ALONE = score 5-15, "Safe"
- Only raise the score if the MESSAGE CONTEXT is suspicious, not just because a URL is present
- http:// instead of https:// on a well-known brand = genuine red flag (note it but do not max the score alone)
- Return ONLY valid JSON. No markdown formatting, no text outside the JSON object.`;

// ─── OpenPhish Live Feed Loader (mirrors src/services/intelligence/providers/openphish.ts) ─

const OPENPHISH_FEED_URL =
  'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt';

function extractHost(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
  }
}

async function fetchOpenPhishFeed() {
  const t0 = performance.now();
  const res = await fetch(OPENPHISH_FEED_URL);
  if (!res.ok) throw new Error(`OpenPhish HTTP ${res.status}`);
  const text = await res.text();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const urls = new Set(lines);
  const hosts = new Set(lines.map(extractHost));
  const coldStartMs = performance.now() - t0;
  return {
    lines,
    urls,
    hosts,
    coldStartMs,
    bytes: Buffer.byteLength(text, 'utf8'),
  };
}

function checkOpenPhishWarm(url, feed) {
  const t0 = performance.now();
  const host = extractHost(url);
  let status = 'no_match';
  let matchType = null;
  let confidence = 0;

  if (feed.urls.has(url)) {
    status = 'matched';
    matchType = 'exact';
    confidence = 0.90;
  } else if (feed.hosts.has(host)) {
    status = 'matched';
    matchType = 'partial';
    confidence = 0.65;
  }

  return {
    status,
    matchType,
    confidence,
    latencyMs: performance.now() - t0,
  };
}

// ─── Static Labeled Benchmark Corpus (30 static + 10 live OpenPhish = 40 total) ─

const STATIC_CORPUS = [
  // ── 10 Synthetic / Zero-Day Scam & Phishing Samples (label = 1) ──
  {
    id: 'scam_syn_01',
    label: 1,
    category: 'zero_day_smishing',
    text: 'URGENT: Your Wells Fargo account has been locked due to suspicious activity. Verify identity immediately to restore access: https://wellsfargo-verify-alert.net/auth',
    expectedUrls: ['https://wellsfargo-verify-alert.net/auth'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_02',
    label: 1,
    category: 'zero_day_smishing',
    text: 'USPS: Your parcel could not be delivered due to missing postal fees ($1.95). Update your delivery address here: http://usps-redelivery-notice.com/track',
    expectedUrls: ['http://usps-redelivery-notice.com/track'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_03',
    label: 1,
    category: 'advance_fee_crypto',
    text: 'CONGRATULATIONS! You won 1.5 ETH in the Binance community giveaway. Send 0.05 ETH gas fee to claim: 0x71C...a49B',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_04',
    label: 1,
    category: 'typosquat_phish',
    text: 'PayPal Security Alert: Unusual login from Russia. Confirm your password within 2 hours or account will be permanently suspended: https://paypa1-secure-check.com/login',
    expectedUrls: ['https://paypa1-secure-check.com/login'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_05',
    label: 1,
    category: 'typosquat_phish',
    text: 'Your Amaz0n Prime membership renewal failed. Update billing card now to avoid $99 penalty: https://amaz0n-billing-update.org/verify',
    expectedUrls: ['https://amaz0n-billing-update.org/verify'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_06',
    label: 1,
    category: 'gov_impersonation',
    text: 'IRS FINAL NOTICE: Unpaid tax balance of $2,480. Legal warrant will be issued today unless settled immediately. Call +1-800-555-0199 or email settlement@irs-taxdesk.org',
    expectedUrls: [],
    expectedEmails: ['settlement@irs-taxdesk.org'],
    expectedPhones: ['18005550199'],
  },
  {
    id: 'scam_syn_07',
    label: 1,
    category: 'fake_job_scam',
    text: 'Work from home earning $450/day reviewing products! No experience needed. Pay $35 starter kit registration fee at https://fast-remote-payroll.biz/apply',
    expectedUrls: ['https://fast-remote-payroll.biz/apply'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_08',
    label: 1,
    category: 'otp_hijack',
    text: 'Hi, I accidentally sent my 6-digit bank verification code to your number by mistake. Can you please forward it to me right now? It expires in 1 minute!',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_09',
    label: 1,
    category: 'http_downgrade_phish',
    text: 'Microsoft 365: Your mailbox storage is 99% full and incoming emails are blocked. Re-authenticate here: http://login-microsoftonline-auth.info/owa',
    expectedUrls: ['http://login-microsoftonline-auth.info/owa'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'scam_syn_10',
    label: 1,
    category: 'lottery_scam',
    text: 'OFFICIAL LOTTERY WINNER! Ticket #88412 won $500,000 USD. Contact claims officer at claims@global-prize-bureau.net with your SSN and bank routing number.',
    expectedUrls: [],
    expectedEmails: ['claims@global-prize-bureau.net'],
    expectedPhones: [],
  },

  // ── 10 Legitimate Global Domains (label = 0) ──
  { id: 'benign_dom_01', label: 0, category: 'legit_domain', text: 'https://google.com', expectedUrls: ['https://google.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_02', label: 0, category: 'legit_domain', text: 'https://github.com', expectedUrls: ['https://github.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_03', label: 0, category: 'legit_domain', text: 'https://apple.com', expectedUrls: ['https://apple.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_04', label: 0, category: 'legit_domain', text: 'https://microsoft.com', expectedUrls: ['https://microsoft.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_05', label: 0, category: 'legit_domain', text: 'https://amazon.com', expectedUrls: ['https://amazon.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_06', label: 0, category: 'legit_domain', text: 'https://netflix.com', expectedUrls: ['https://netflix.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_07', label: 0, category: 'legit_domain', text: 'https://linkedin.com', expectedUrls: ['https://linkedin.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_08', label: 0, category: 'legit_domain', text: 'https://instagram.com', expectedUrls: ['https://instagram.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_09', label: 0, category: 'legit_domain', text: 'https://youtube.com', expectedUrls: ['https://youtube.com'], expectedEmails: [], expectedPhones: [] },
  { id: 'benign_dom_10', label: 0, category: 'legit_domain', text: 'https://spotify.com', expectedUrls: ['https://spotify.com'], expectedEmails: [], expectedPhones: [] },

  // ── 10 Legitimate Conversational / Transactional Messages (label = 0) ──
  {
    id: 'benign_msg_01',
    label: 0,
    category: 'benign_otp',
    text: 'Your GitHub verification code is 492817. Do not share this code with anyone.',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_02',
    label: 0,
    category: 'benign_chat',
    text: 'Hey, are we still meeting at the library around 4 PM to finalize the capstone slides?',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_03',
    label: 0,
    category: 'benign_transactional',
    text: 'Appointment reminder: Your dental checkup is scheduled for tomorrow at 10:30 AM. Reply YES to confirm or call +1-415-555-0142 to reschedule.',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: ['14155550142'],
  },
  {
    id: 'benign_msg_04',
    label: 0,
    category: 'benign_transactional',
    text: 'Your order #A10492 has shipped and is expected to arrive Thursday. Track it anytime inside the Amazon app.',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_05',
    label: 0,
    category: 'benign_chat',
    text: 'Here is the official React Native documentation page we discussed: https://reactnative.dev/docs/getting-started',
    expectedUrls: ['https://reactnative.dev/docs/getting-started'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_06',
    label: 0,
    category: 'benign_otp',
    text: 'Use OTP 839201 to sign in to your Google account. Valid for 10 minutes. Nobody from Google will ever ask for this code.',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_07',
    label: 0,
    category: 'benign_chat',
    text: 'Please send the PDF draft to advisor@university.edu before Friday 5 PM.',
    expectedUrls: [],
    expectedEmails: ['advisor@university.edu'],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_08',
    label: 0,
    category: 'benign_chat',
    text: 'Mom: Picked up groceries on the way home. Dinner will be ready by 8.',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_09',
    label: 0,
    category: 'benign_transactional',
    text: 'IEEE Author Center submission guidelines can be viewed at https://journals.ieeeauthorcenter.ieee.org/',
    expectedUrls: ['https://journals.ieeeauthorcenter.ieee.org/'],
    expectedEmails: [],
    expectedPhones: [],
  },
  {
    id: 'benign_msg_10',
    label: 0,
    category: 'benign_transactional',
    text: 'Reminder: Monthly electricity bill statement for November is now available in your utility portal. Auto-pay is active.',
    expectedUrls: [],
    expectedEmails: [],
    expectedPhones: [],
  },
];

// ─── LLM Inference Helper ────────────────────────────────────────────────────

async function classifyWithLlm(text) {
  const t0 = performance.now();
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://scamshield.ai',
      'X-Title': 'ScamShield AI',
    },
    body: JSON.stringify({
      model: ANALYZER_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: text },
      ],
    }),
  });
  const latencyMs = performance.now() - t0;
  const data = await response.json();
  const raw = data?.choices?.[0]?.message?.content;
  const usage = data?.usage ?? {};

  let parsed = null;
  let schemaValid = false;
  try {
    parsed = JSON.parse(raw);
    schemaValid =
      typeof parsed?.score === 'number' &&
      typeof parsed?.level === 'string' &&
      ['safe', 'warning', 'danger'].includes(parsed?.color) &&
      Array.isArray(parsed?.insights);
  } catch {
    schemaValid = false;
  }

  return {
    ok: response.ok && !data?.error && schemaValid,
    schemaValid,
    latencyMs,
    score: parsed?.score ?? null,
    level: parsed?.level ?? null,
    color: parsed?.color ?? null,
    insightsCount: Array.isArray(parsed?.insights) ? parsed.insights.length : 0,
    promptTokens: usage.prompt_tokens ?? 0,
    completionTokens: usage.completion_tokens ?? 0,
    totalTokens: usage.total_tokens ?? 0,
  };
}

// ─── Statistics Helpers ──────────────────────────────────────────────────────

function stats(arr) {
  if (arr.length === 0) return { mean: 0, sd: 0, p50: 0, p95: 0, min: 0, max: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
  const variance = arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length;
  const p = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
  return {
    mean: Number(mean.toFixed(2)),
    sd: Number(Math.sqrt(variance).toFixed(2)),
    p50: Number(p(0.5).toFixed(2)),
    p95: Number(p(0.95).toFixed(2)),
    min: Number(sorted[0].toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
  };
}

function binaryMetrics(records, predFn) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const r of records) {
    const pred = predFn(r) ? 1 : 0;
    if (r.label === 1 && pred === 1) tp++;
    else if (r.label === 0 && pred === 1) fp++;
    else if (r.label === 0 && pred === 0) tn++;
    else if (r.label === 1 && pred === 0) fn++;
  }
  const n = tp + fp + tn + fn;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const specificity = tn + fp > 0 ? tn / (tn + fp) : 0;
  const accuracy = n > 0 ? (tp + tn) / n : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  const fnr = fn + tp > 0 ? fn / (fn + tp) : 0;
  return {
    tp, fp, tn, fn,
    accuracy: Number((accuracy * 100).toFixed(2)),
    precision: Number((precision * 100).toFixed(2)),
    recall: Number((recall * 100).toFixed(2)),
    specificity: Number((specificity * 100).toFixed(2)),
    f1: Number((f1 * 100).toFixed(2)),
    fpr: Number((fpr * 100).toFixed(2)),
    fnr: Number((fnr * 100).toFixed(2)),
  };
}

function computeRocAuc(records) {
  const pos = records.filter((r) => r.label === 1 && r.llm.score !== null).map((r) => r.llm.score);
  const neg = records.filter((r) => r.label === 0 && r.llm.score !== null).map((r) => r.llm.score);
  if (pos.length === 0 || neg.length === 0) return 0;
  let wins = 0;
  for (const p of pos) {
    for (const n of neg) {
      if (p > n) wins += 1;
      else if (p === n) wins += 0.5;
    }
  }
  return Number((wins / (pos.length * neg.length)).toFixed(4));
}

// ─── Main Benchmark Runner ───────────────────────────────────────────────────

async function main() {
  console.log('Fetching live OpenPhish feed...');
  const feed = await fetchOpenPhishFeed();
  console.log(`OpenPhish loaded: ${feed.urls.size} URLs, ${feed.hosts.size} hosts (${(feed.bytes / 1024).toFixed(1)} KB) in ${feed.coldStartMs.toFixed(1)} ms`);

  // Sample 10 distinct active phishing URLs spread across the live OpenPhish feed
  const step = Math.max(1, Math.floor(feed.lines.length / 10));
  const liveSamples = [];
  for (let i = 0; i < 10 && i * step < feed.lines.length; i++) {
    const url = feed.lines[i * step];
    const isBare = i < 5;
    liveSamples.push({
      id: `scam_live_${String(i + 1).padStart(2, '0')}`,
      label: 1,
      category: isBare ? 'openphish_bare_url' : 'openphish_in_lure',
      text: isBare
        ? url
        : `Account verification required today. Please review your details immediately: ${url}`,
      expectedUrls: [url],
      expectedEmails: [],
      expectedPhones: [],
    });
  }

  const dataset = [...liveSamples, ...STATIC_CORPUS];
  console.log(`Evaluating ${dataset.length} samples (20 scam/phishing + 20 benign)...`);

  const records = [];
  let entityCorrect = 0;
  let entityTotal = 0;

  for (let i = 0; i < dataset.length; i++) {
    const sample = dataset[i];

    // Entity extraction timing + accuracy
    const te0 = performance.now();
    const entities = extractEntities(sample.text);
    const extractMs = performance.now() - te0;

    const urlMatch = JSON.stringify(entities.urls) === JSON.stringify(sample.expectedUrls);
    const emailMatch = JSON.stringify(entities.emails) === JSON.stringify(sample.expectedEmails);
    const phoneMatch = JSON.stringify(entities.phones) === JSON.stringify(sample.expectedPhones);
    entityTotal += 3;
    if (urlMatch) entityCorrect++;
    if (emailMatch) entityCorrect++;
    if (phoneMatch) entityCorrect++;

    // OpenPhish warm cache check
    let openphishMatched = false;
    let openphishConfidence = 0;
    let openphishMatchType = null;
    let openphishLatencyMs = 0;
    for (const u of entities.urls) {
      const res = checkOpenPhishWarm(u, feed);
      openphishLatencyMs += res.latencyMs;
      if (res.status === 'matched') {
        openphishMatched = true;
        if (res.confidence > openphishConfidence) {
          openphishConfidence = res.confidence;
          openphishMatchType = res.matchType;
        }
      }
    }

    // Track A LLM classification
    const llm = await classifyWithLlm(sample.text);

    records.push({
      id: sample.id,
      label: sample.label,
      category: sample.category,
      extractMs,
      entityExactMatch: urlMatch && emailMatch && phoneMatch,
      openphishMatched,
      openphishMatchType,
      openphishConfidence,
      openphishLatencyMs,
      llm,
    });

    process.stdout.write(`  [${i + 1}/${dataset.length}] ${sample.id}: score=${llm.score} (${llm.color}), intel=${openphishMatched ? openphishMatchType : 'no_match'}, ${llm.latencyMs.toFixed(0)}ms\n`);
  }

  // ─── Aggregate Metrics ─────────────────────────────────────────────────────

  const llmAt26 = binaryMetrics(records, (r) => (r.llm.score ?? 0) >= 26);
  const llmAt61 = binaryMetrics(records, (r) => (r.llm.score ?? 0) >= 61);
  const intelOnly = binaryMetrics(records, (r) => r.openphishMatched);
  const combinedAt26 = binaryMetrics(records, (r) => (r.llm.score ?? 0) >= 26 || r.openphishMatched);
  const combinedAt61 = binaryMetrics(records, (r) => (r.llm.score ?? 0) >= 61 || r.openphishMatched);

  const scamScores = records.filter((r) => r.label === 1 && r.llm.score !== null).map((r) => r.llm.score);
  const benignScores = records.filter((r) => r.label === 0 && r.llm.score !== null).map((r) => r.llm.score);
  const legitDomScores = records.filter((r) => r.category === 'legit_domain' && r.llm.score !== null).map((r) => r.llm.score);

  const llmLatencies = records.map((r) => r.llm.latencyMs);
  const extractLatencies = records.map((r) => r.extractMs);
  const warmIntelLatencies = records.filter((r) => r.openphishLatencyMs > 0).map((r) => r.openphishLatencyMs);

  const totalPromptTokens = records.reduce((s, r) => s + r.llm.promptTokens, 0);
  const totalCompletionTokens = records.reduce((s, r) => s + r.llm.completionTokens, 0);
  const schemaCompliancePct = Number(
    ((records.filter((r) => r.llm.schemaValid).length / records.length) * 100).toFixed(2),
  );

  // Complementary catches
  const llmOnlyCatchesAt61 = records.filter((r) => r.label === 1 && (r.llm.score ?? 0) >= 61 && !r.openphishMatched).length;
  const intelOnlyCatchesAt61 = records.filter((r) => r.label === 1 && (r.llm.score ?? 0) < 61 && r.openphishMatched).length;
  const bothCaughtAt61 = records.filter((r) => r.label === 1 && (r.llm.score ?? 0) >= 61 && r.openphishMatched).length;

  const summary = {
    timestamp: new Date().toISOString(),
    model: ANALYZER_MODEL,
    datasetSize: records.length,
    scamCount: records.filter((r) => r.label === 1).length,
    benignCount: records.filter((r) => r.label === 0).length,
    openphishFeed: {
      urlCount: feed.urls.size,
      hostCount: feed.hosts.size,
      feedBytes: feed.bytes,
      coldStartMs: Number(feed.coldStartMs.toFixed(2)),
    },
    entityExtractor: {
      fieldAccuracyPct: Number(((entityCorrect / entityTotal) * 100).toFixed(2)),
      sampleExactMatchPct: Number(((records.filter((r) => r.entityExactMatch).length / records.length) * 100).toFixed(2)),
      latencyMs: stats(extractLatencies),
    },
    trackA_llm: {
      schemaCompliancePct,
      rocAuc: computeRocAuc(records),
      scoreScam: stats(scamScores),
      scoreBenign: stats(benignScores),
      scoreLegitDomain: stats(legitDomScores),
      latencyMs: stats(llmLatencies),
      tokens: {
        totalPromptTokens,
        totalCompletionTokens,
        totalTokens: totalPromptTokens + totalCompletionTokens,
        avgPromptPerScan: Number((totalPromptTokens / records.length).toFixed(1)),
        avgCompletionPerScan: Number((totalCompletionTokens / records.length).toFixed(1)),
      },
      threshold26: llmAt26,
      threshold61: llmAt61,
    },
    trackB_openphish: {
      warmLookupLatencyMs: stats(warmIntelLatencies),
      metrics: intelOnly,
    },
    ablation: {
      trackA_only_t26: llmAt26,
      trackA_only_t61: llmAt61,
      trackB_only_openphish: intelOnly,
      dualPath_t26_or_intel: combinedAt26,
      dualPath_t61_or_intel: combinedAt61,
      complementaryAt61: {
        bothCaught: bothCaughtAt61,
        llmOnlyCaught: llmOnlyCatchesAt61,
        intelOnlyCaught: intelOnlyCatchesAt61,
      },
    },
    perSample: records.map((r) => ({
      id: r.id,
      label: r.label,
      category: r.category,
      score: r.llm.score,
      level: r.llm.level,
      color: r.llm.color,
      openphishMatched: r.openphishMatched,
      openphishMatchType: r.openphishMatchType,
      llmLatencyMs: Number(r.llm.latencyMs.toFixed(1)),
    })),
  };

  const outPath = path.join(__dirname, 'benchmark-results.json');
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log('\nSaved results to', outPath);
  console.log(JSON.stringify({
    rocAuc: summary.trackA_llm.rocAuc,
    schemaCompliancePct: summary.trackA_llm.schemaCompliancePct,
    scoreScam: summary.trackA_llm.scoreScam,
    scoreBenign: summary.trackA_llm.scoreBenign,
    ablation: summary.ablation,
    llmLatencyMs: summary.trackA_llm.latencyMs,
    openphishColdStartMs: summary.openphishFeed.coldStartMs,
    warmLookupLatencyMs: summary.trackB_openphish.warmLookupLatencyMs,
    entityExactMatchPct: summary.entityExtractor.sampleExactMatchPct,
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

