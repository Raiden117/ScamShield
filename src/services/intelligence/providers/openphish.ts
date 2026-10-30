/**
 * OpenPhish Community Feed Provider
 *
 * Fetches the OpenPhish active phishing URL list from the official GitHub
 * mirror and checks whether any extracted URL appears in it.
 *
 * Why GitHub mirror instead of openphish.com directly?
 *   - raw.githubusercontent.com returns CORS headers (Access-Control-Allow-Origin: *)
 *     so it works in both the native app AND the web build.
 *   - openphish.com does NOT return CORS headers — blocked in browsers.
 *
 * Feed source:  https://github.com/openphish/public_feed
 * Feed URL:     https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt
 * Update cycle: Every 12 hours by OpenPhish.
 *
 * NO registration, NO API key required.
 *
 * Matching strategy:
 *   1. Exact URL match         → confidence 0.90
 *   2. Exact domain match      → confidence 0.65 (same host, different path)
 *
 * Caching:
 *   Feed is stored in module-level memory for the lifetime of the app session.
 *   A 12-hour TTL prevents redundant network calls across multiple analyses.
 */

import type {
  EvidenceItem,
  IntelligenceProvider,
  ProviderResult,
} from '../types';

// ─── Constants ────────────────────────────────────────────────────────────────

const FEED_URL =
  'https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt';

const TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// ─── In-memory feed cache ─────────────────────────────────────────────────────

type FeedCache = {
  urls: Set<string>;
  hosts: Set<string>;
  fetchedAt: number;
};

let feedCache: FeedCache | null = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function now(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
  }
}

function isCacheValid(): boolean {
  return (
    feedCache !== null &&
    Date.now() - feedCache.fetchedAt < CACHE_TTL_MS
  );
}

// ─── Feed fetcher ─────────────────────────────────────────────────────────────

async function fetchFeed(): Promise<FeedCache> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(FEED_URL, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const text = await res.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const urls = new Set(lines);
    const hosts = new Set(lines.map(extractHost));

    return { urls, hosts, fetchedAt: Date.now() };
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function getOrFetchFeed(): Promise<FeedCache> {
  if (isCacheValid()) return feedCache!;
  feedCache = await fetchFeed();
  return feedCache;
}

// ─── Adapter ──────────────────────────────────────────────────────────────────

export class OpenPhishProvider implements IntelligenceProvider {
  readonly name = 'OpenPhish';

  async checkUrl(url: string): Promise<ProviderResult> {
    const retrievedAt = now();

    let feed: FeedCache;
    try {
      feed = await getOrFetchFeed();
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        providerName: this.name,
        status: 'unavailable',
        evidence: [],
        message: isAbort
          ? 'OpenPhish feed request timed out after 12 seconds.'
          : `Could not fetch OpenPhish feed: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt,
      };
    }

    const host = extractHost(url);

    // ── Exact URL match ──────────────────────────────────────────────────────
    if (feed.urls.has(url)) {
      const evidence: EvidenceItem = {
        id: makeId('op'),
        sourceName: this.name,
        sourceUrl: 'https://openphish.com',
        summary:
          `This exact URL is listed in the OpenPhish active phishing feed. ` +
          `OpenPhish detected it as an active phishing site.`,
        matchedEntity: url,
        matchType: 'exact',
        reportedAt: null, // OpenPhish feed provides no per-URL timestamps
        retrievedAt,
        verification: 'verified', // OpenPhish verifies before publishing
        confidence: 0.90,
        confidenceReason:
          'Exact URL matched an entry in the OpenPhish community feed, ' +
          'which only lists URLs after automated verification.',
        limitations:
          'OpenPhish feed updates every 12 hours. ' +
          'Very new phishing pages may not yet appear. ' +
          'Feed entry timestamps are not published.',
        threatCategory: 'phishing',
      };

      return {
        providerName: this.name,
        status: 'matched',
        evidence: [evidence],
        message: null,
        retrievedAt,
      };
    }

    // ── Domain-level match ───────────────────────────────────────────────────
    if (feed.hosts.has(host)) {
      const evidence: EvidenceItem = {
        id: makeId('op'),
        sourceName: this.name,
        sourceUrl: 'https://openphish.com',
        summary:
          `The domain "${host}" hosts one or more URLs listed in the OpenPhish ` +
          `active phishing feed. The submitted path may differ from the exact ` +
          `phishing path on record.`,
        matchedEntity: host,
        matchType: 'partial',
        reportedAt: null,
        retrievedAt,
        verification: 'unverified',
        confidence: 0.65,
        confidenceReason:
          'The domain matched an OpenPhish feed entry, but the exact URL path ' +
          'did not match. The specific submitted URL may or may not be malicious.',
        limitations:
          'Domain-level match only. The phishing page may be on a different path. ' +
          'OpenPhish feed updates every 12 hours.',
        threatCategory: 'phishing',
      };

      return {
        providerName: this.name,
        status: 'matched',
        evidence: [evidence],
        message: null,
        retrievedAt,
      };
    }

    // ── No match ─────────────────────────────────────────────────────────────
    return {
      providerName: this.name,
      status: 'no_match',
      evidence: [],
      message: `URL and domain not found in OpenPhish feed (${feed.urls.size.toLocaleString()} entries checked).`,
      retrievedAt,
    };
  }
}

/**
 * Exposed for testing — lets tests inject a pre-built feed cache
 * without making real network requests.
 */
export function _setFeedCacheForTesting(cache: FeedCache | null): void {
  feedCache = cache;
}

export type { FeedCache as OpenPhishFeedCache };
