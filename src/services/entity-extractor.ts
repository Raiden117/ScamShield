/**
 * Entity Extractor
 *
 * Parses raw message text and returns normalized entities suitable for
 * external intelligence lookups.  Only entities that can be reliably
 * extracted with regex are returned; ambiguous tokens are dropped rather
 * than guessed.
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export type ExtractedEntities = {
  /** Full URLs as they appeared in the text */
  urls: string[];
  /** Lowercase, protocol-stripped, path-stripped domains */
  domains: string[];
  /** E.164-normalised phone numbers (digits only, may include country code) */
  phones: string[];
  /** Lower-cased email addresses */
  emails: string[];
  /** Original text (unchanged) */
  originalText: string;
};

// ─── Regex ───────────────────────────────────────────────────────────────────

/**
 * Matches http / https / ftp URLs.
 * Intentionally conservative — no javascript: or data: URIs.
 */
const URL_RE =
  /https?:\/\/(?:[a-zA-Z0-9\-._~:/?#[\]@!$&'()*+,;=%])+/gi;

/**
 * Matches typical domain-like tokens that look like example.com.
 * Only used as a fallback when no full URL is found.
 * Must have a valid TLD of 2–6 chars.
 */
const BARE_DOMAIN_RE =
  /\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,6}\b/g;

/**
 * Matches E.164-style phone numbers: optional +, 7–15 digits,
 * with optional separators (spaces, dashes, dots, parens).
 */
const PHONE_RE =
  /(?:\+?(\d[\s\-.]?){7,15})/g;

/** Matches standard email addresses. */
const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Strip protocol, trailing slashes, and path/query from a URL to get the host. */
function urlToHost(url: string): string {
  try {
    // URL constructor handles encoding edge-cases
    return new URL(url).hostname.toLowerCase();
  } catch {
    // Fallback: strip protocol manually
    return url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
  }
}

/** Remove non-digit characters from a phone match to get a comparable token. */
function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '');
}

/** Is the phone string plausibly real? 7–15 digits after stripping separators. */
function isPlausiblePhone(digits: string): boolean {
  return digits.length >= 7 && digits.length <= 15;
}

/** Deduplicate an array while preserving insertion order. */
function dedup<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Extract all recognisable entities from `text`.
 *
 * @param text  Raw message / OCR text.
 * @returns     Normalised entity collections.  Any array may be empty.
 */
export function extractEntities(text: string): ExtractedEntities {
  const trimmed = text.trim();

  // ── URLs ──────────────────────────────────────────────────────────────────
  const rawUrls = (trimmed.match(URL_RE) ?? []).map((u) => u.trim());
  const urls = dedup(rawUrls);

  // ── Domains ───────────────────────────────────────────────────────────────
  const fromUrls = urls.map(urlToHost);
  const bareDomains = (trimmed.match(BARE_DOMAIN_RE) ?? [])
    .map((d) => d.toLowerCase())
    // Filter out tokens that look like email addresses (already captured above)
    .filter((d) => !d.includes('@'));
  const domains = dedup([...fromUrls, ...bareDomains]);

  // ── Phones ────────────────────────────────────────────────────────────────
  const rawPhones = trimmed.match(PHONE_RE) ?? [];
  const phones = dedup(
    rawPhones
      .map(normalizePhone)
      .filter(isPlausiblePhone),
  );

  // ── Emails ────────────────────────────────────────────────────────────────
  const emails = dedup(
    (trimmed.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()),
  );

  return { urls, domains, phones, emails, originalText: trimmed };
}
