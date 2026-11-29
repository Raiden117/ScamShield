/**
 * Deterministic Homoglyph & Typosquatting Detector
 *
 * Pre-screens extracted domains and raw URLs/host tokens for visual spoofing
 * techniques that subword LLM tokenizers and static blocklists frequently miss:
 *   1. Digraph visual homoglyphs (rn → m, vv → w, cl → d)
 *   2. Leet / confusable character substitutions (0 → o, 1/l → i, 3 → e, etc.)
 *   3. Punycode IDN (xn--) and mixed-script Unicode confusables (Cyrillic/Greek)
 *   4. Low-edit-distance brand typosquatting (e.g. instagramm.com, microsft.com)
 *   5. Brand impersonation in untrusted subdomains or hyphenated phishing lures
 *
 * Pure and synchronous — zero network calls, zero runtime exceptions.
 */

import { extractEntities } from './entity-extractor';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TyposquatMatchType =
  | 'visual-homoglyph'
  | 'idn-homoglyph'
  | 'typosquat'
  | 'brand-impersonation';

export type TyposquatFinding = {
  /** Extracted suspicious domain (lowercase) */
  domain: string;
  /** Official brand domain being impersonated */
  targetBrand: string;
  /** Detection mechanism that triggered */
  matchType: TyposquatMatchType;
  /** Short UI insight title */
  title: string;
  /** Human-readable explanation naming the exact domain and spoofing technique */
  desc: string;
  /** Deterministic minimum severity score (0–99) */
  minScore: number;
};

export type TyposquatAnalysis = {
  findings: TyposquatFinding[];
  highestScore: number;
};

// ─── Brand Registry & Trusted Domains ────────────────────────────────────────

type ProtectedBrand = {
  brand: string;
  officialDomain: string;
};

const PROTECTED_BRANDS: readonly ProtectedBrand[] = [
  { brand: 'microsoft', officialDomain: 'microsoft.com' },
  { brand: 'google', officialDomain: 'google.com' },
  { brand: 'apple', officialDomain: 'apple.com' },
  { brand: 'amazon', officialDomain: 'amazon.com' },
  { brand: 'paypal', officialDomain: 'paypal.com' },
  { brand: 'instagram', officialDomain: 'instagram.com' },
  { brand: 'facebook', officialDomain: 'facebook.com' },
  { brand: 'whatsapp', officialDomain: 'whatsapp.com' },
  { brand: 'netflix', officialDomain: 'netflix.com' },
  { brand: 'linkedin', officialDomain: 'linkedin.com' },
  { brand: 'github', officialDomain: 'github.com' },
  { brand: 'spotify', officialDomain: 'spotify.com' },
  { brand: 'dropbox', officialDomain: 'dropbox.com' },
  { brand: 'adobe', officialDomain: 'adobe.com' },
  { brand: 'wellsfargo', officialDomain: 'wellsfargo.com' },
  { brand: 'bankofamerica', officialDomain: 'bankofamerica.com' },
  { brand: 'citibank', officialDomain: 'citibank.com' },
  { brand: 'chase', officialDomain: 'chase.com' },
  { brand: 'coinbase', officialDomain: 'coinbase.com' },
  { brand: 'binance', officialDomain: 'binance.com' },
  { brand: 'discord', officialDomain: 'discord.com' },
  { brand: 'outlook', officialDomain: 'outlook.com' },
  { brand: 'icloud', officialDomain: 'icloud.com' },
  { brand: 'fedex', officialDomain: 'fedex.com' },
  { brand: 'usps', officialDomain: 'usps.com' },
];

/** Exact registrable domains allowed without raising impersonation flags. */
const TRUSTED_DOMAINS = new Set<string>([
  ...PROTECTED_BRANDS.map((b) => b.officialDomain),
  'microsoftonline.com',
  'office.com',
  'live.com',
  'azure.com',
  'aka.ms',
  'youtube.com',
  'youtu.be',
  'gmail.com',
  'googleusercontent.com',
  'fb.com',
  'x.com',
  'twitter.com',
  'steampowered.com',
  'steamcommunity.com',
  'apple.co',
  'amzn.to',
  'paypal.me',
  'google.co.uk',
  'google.co.in',
  'amazon.co.uk',
  'amazon.in',
  'amazon.de',
]);

const TWO_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'co.in',
  'net.in',
  'org.in',
  'com.au',
  'net.au',
  'co.jp',
  'co.nz',
  'com.br',
]);

const LURE_TOKENS = new Set([
  'verify',
  'verification',
  'login',
  'signin',
  'secure',
  'security',
  'alert',
  'update',
  'support',
  'account',
  'auth',
  'recover',
  'recovery',
  'billing',
  'confirm',
  'notice',
  'redelivery',
  'claim',
  'wallet',
  'suspend',
  'suspended',
]);

// ─── Unicode & Visual Homoglyph Maps ─────────────────────────────────────────

const UNICODE_CONFUSABLES: Record<string, string> = {
  // Cyrillic
  '\u0430': 'a', // а
  '\u0435': 'e', // е
  '\u043e': 'o', // о
  '\u0440': 'p', // р
  '\u0441': 'c', // с
  '\u0443': 'y', // у
  '\u0445': 'x', // х
  '\u0456': 'i', // і
  '\u0458': 'j', // ј
  '\u0455': 's', // ѕ
  '\u0501': 'd', // ԁ
  '\u0261': 'g', // ɡ
  '\u04cf': 'l', // ӏ
  // Greek
  '\u03b1': 'a', // α
  '\u03bf': 'o', // ο
  '\u03c1': 'p', // ρ
  '\u03b5': 'e', // ε
  '\u03b9': 'i', // ι
  '\u03ba': 'k', // κ
};

const NON_ASCII_RE = /[^\x00-\x7F]/;
const UNICODE_DOMAIN_CANDIDATE_RE = /(?:https?:\/\/)?([^\s/]+\.[^\s/]{2,})/gi;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function stripWwwAndPort(rawHost: string): string {
  return rawHost
    .toLowerCase()
    .trim()
    .replace(/\.+$/, '')
    .split(':')[0]
    .replace(/^www\./, '');
}

function getRegistrableDomain(host: string): string {
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (TWO_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

function getPrimaryLabel(regDomain: string): string {
  return regDomain.split('.')[0] ?? regDomain;
}

function replaceUnicodeConfusables(input: string): string {
  let out = '';
  for (const ch of input.toLowerCase()) {
    out += UNICODE_CONFUSABLES[ch] ?? ch;
  }
  return out;
}

/**
 * Normalize visual digraphs and 1337 substitutions into a canonical ASCII skeleton.
 * Returns both the primary skeleton and an `i`/`l`-folded variant plus detected tricks.
 */
function buildVisualSkeleton(label: string): {
  skeleton: string;
  ilFolded: string;
  tricks: string[];
} {
  const tricks: string[] = [];
  let s = replaceUnicodeConfusables(label);

  if (s !== label.toLowerCase()) {
    tricks.push('Unicode confusable glyphs');
  }
  if (s.includes('rn')) {
    s = s.replace(/rn/g, 'm');
    tricks.push('"rn" → "m" visual digraph');
  }
  if (s.includes('vv')) {
    s = s.replace(/vv/g, 'w');
    tricks.push('"vv" → "w" visual digraph');
  }
  if (s.includes('cl')) {
    s = s.replace(/cl/g, 'd');
    tricks.push('"cl" → "d" visual digraph');
  }

  const beforeDigits = s;
  s = s
    .replace(/0/g, 'o')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');

  if (s !== beforeDigits) {
    tricks.push('digit/symbol character substitution');
  }

  const hasDigitOne = s.includes('1');
  if (hasDigitOne) {
    tricks.push('"1" → "l/i" homoglyph');
  }

  // Fold 1, l, and i together in ilFolded so paypa1 / paypai / goog1e match reliably
  const ilFolded = s.replace(/[1li]/g, 'i');
  const skeleton = s.replace(/1/g, 'l');

  return { skeleton, ilFolded, tricks };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,       // deletion
        curr[j - 1] + 1,   // insertion
        prev[j - 1] + cost // substitution
      );
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function collectCandidateHosts(text: string): string[] {
  const extracted = extractEntities(text).domains;
  const extra: string[] = [];

  // Also capture mixed-script / Punycode hosts that ASCII BARE_DOMAIN_RE may omit
  for (const match of text.matchAll(UNICODE_DOMAIN_CANDIDATE_RE)) {
    const rawHost = match[1]
      .split(/[/?#]/)[0]
      .replace(/[),.;:!?'"`]+$/, '');
    if (rawHost && (NON_ASCII_RE.test(rawHost) || rawHost.toLowerCase().includes('xn--'))) {
      extra.push(rawHost);
    }
  }

  return [...new Set([...extracted, ...extra].map(stripWwwAndPort).filter(Boolean))];
}

// ─── Core Evaluator ───────────────────────────────────────────────────────────

function evaluateHost(host: string): TyposquatFinding | null {
  const regDomain = getRegistrableDomain(host);
  if (TRUSTED_DOMAINS.has(regDomain)) {
    return null;
  }

  const labels = host.split('.').filter(Boolean);
  const primaryLabel = getPrimaryLabel(regDomain);

  // 1. Punycode IDN (xn--) or mixed-script Unicode homoglyph check
  if (labels.some((l) => l.startsWith('xn--')) || NON_ASCII_RE.test(host)) {
    const { ilFolded } = buildVisualSkeleton(primaryLabel);
    const matchedBrand = PROTECTED_BRANDS.find(
      (b) => buildVisualSkeleton(b.brand).ilFolded === ilFolded,
    );
    return {
      domain: host,
      targetBrand: matchedBrand ? matchedBrand.officialDomain : regDomain,
      matchType: 'idn-homoglyph',
      title: 'IDN / Unicode Homoglyph Domain Detected',
      desc: matchedBrand
        ? `Domain "${host}" uses internationalized/non-ASCII characters to mimic "${matchedBrand.officialDomain}".`
        : `Domain "${host}" contains Punycode ("xn--") or non-ASCII homoglyph characters commonly used in spoofing.`,
      minScore: 88,
    };
  }

  // 2. Visual homoglyph & digraph skeleton check (rn → m, vv → w, cl → d, 0 → o, 1 → l/i)
  const { skeleton, ilFolded, tricks } = buildVisualSkeleton(primaryLabel);
  for (const entry of PROTECTED_BRANDS) {
    const brandSkeleton = buildVisualSkeleton(entry.brand);
    const matchesSkeleton =
      skeleton === brandSkeleton.skeleton || ilFolded === brandSkeleton.ilFolded;

    if (matchesSkeleton && tricks.length > 0) {
      const trickLabel = tricks.join(' + ');
      return {
        domain: host,
        targetBrand: entry.officialDomain,
        matchType: 'visual-homoglyph',
        title: 'Visual Homoglyph Spoofing Detected',
        desc: `Domain "${host}" mimics "${entry.officialDomain}" using ${trickLabel}.`,
        minScore: 88,
      };
    }

    // Exact same brand name on a different/untrusted TLD (e.g. microsoft.xyz, paypal.support)
    if (
      primaryLabel === entry.brand &&
      regDomain !== entry.officialDomain &&
      !TRUSTED_DOMAINS.has(regDomain)
    ) {
      return {
        domain: host,
        targetBrand: entry.officialDomain,
        matchType: 'brand-impersonation',
        title: 'Suspicious Brand TLD Mismatch',
        desc: `Domain "${host}" uses the "${entry.brand}" brand on an unverified domain rather than "${entry.officialDomain}".`,
        minScore: 78,
      };
    }
  }

  // 3. Edit-distance typosquatting (only for brands >= 6 chars to avoid short-word false positives)
  for (const entry of PROTECTED_BRANDS) {
    if (entry.brand.length < 6) continue;
    const dist = levenshtein(primaryLabel, entry.brand);

    // Require length proximity and matching first character for distance-2 matches
    const validDist2 =
      dist === 2 &&
      entry.brand.length >= 9 &&
      Math.abs(primaryLabel.length - entry.brand.length) <= 2 &&
      primaryLabel[0] === entry.brand[0];

    if (dist === 1 || validDist2) {
      return {
        domain: host,
        targetBrand: entry.officialDomain,
        matchType: 'typosquat',
        title: 'Typosquatted Domain Detected',
        desc: `Domain "${host}" differs from legitimate "${entry.officialDomain}" by ${dist} character edit${dist === 1 ? '' : 's'}.`,
        minScore: 84,
      };
    }
  }

  // 4. Brand impersonation inside untrusted subdomains or hyphenated lure domains
  const subdomainLabels = labels.slice(0, Math.max(0, labels.length - 2));
  const hyphenTokens = primaryLabel.split('-').filter(Boolean);
  const hasLureToken = [...subdomainLabels, ...hyphenTokens].some((t) =>
    LURE_TOKENS.has(t),
  );

  for (const entry of PROTECTED_BRANDS) {
    const brandInSubdomain = subdomainLabels.some(
      (sub) => sub === entry.brand || sub.includes(`${entry.brand}-`),
    );
    const brandInHyphenLure =
      hyphenTokens.includes(entry.brand) && hasLureToken;

    if (brandInSubdomain || brandInHyphenLure) {
      return {
        domain: host,
        targetBrand: entry.officialDomain,
        matchType: 'brand-impersonation',
        title: 'Brand Impersonation Domain Detected',
        desc: `Untrusted domain "${host}" embeds the "${entry.brand}" brand${hasLureToken ? ' alongside phishing lure terms' : ' as a deceptive subdomain'}.`,
        minScore: 80,
      };
    }
  }

  return null;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Inspect text for homoglyph, Punycode, typosquatting, and brand-impersonation domains.
 */
export function detectTyposquats(text: string): TyposquatAnalysis {
  if (!text || !text.trim()) {
    return { findings: [], highestScore: 0 };
  }

  const hosts = collectCandidateHosts(text);
  const findings: TyposquatFinding[] = [];
  const seenDomains = new Set<string>();

  for (const host of hosts) {
    if (seenDomains.has(host)) continue;
    const match = evaluateHost(host);
    if (match) {
      seenDomains.add(host);
      findings.push(match);
    }
  }

  const highestScore = findings.reduce(
    (max, f) => Math.max(max, f.minScore),
    0,
  );

  return { findings, highestScore };
}
