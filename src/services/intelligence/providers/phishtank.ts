/**
 * PhishTank Provider Adapter
 *
 * Checks a single URL against the PhishTank community database.
 * PhishTank's API:
 *   Endpoint : POST https://checkurl.phishtank.com/checkurl/
 *   Body     : application/x-www-form-urlencoded  { url, format, app_key? }
 *   Auth     : optional `app_key` — without it, strict IP-based rate limits apply
 *   CORS     : no CORS headers — works fine on iOS/Android, blocked in browsers
 *
 * On web (browser) the request will fail with a network error because PhishTank
 * does not return CORS headers.  The adapter catches this and returns status
 * 'unavailable' with an explanatory message so the UI degrades gracefully.
 *
 * Docs: https://www.phishtank.com/api_info.php
 */

import { Platform } from 'react-native';
import type {
  EvidenceItem,
  IntelligenceProvider,
  ProviderResult,
} from '../types';

// ─── PhishTank response shape ─────────────────────────────────────────────────

type PhishTankResponse = {
  meta?: {
    timestamp?: string;
    server_time?: string;
  };
  results?: {
    url?: string;
    in_database?: boolean;
    phish_id?: number;
    phish_detail_url?: string;
    verified?: boolean;
    verified_at?: string;
    valid?: boolean;
  };
};

// ─── Constants ────────────────────────────────────────────────────────────────

const ENDPOINT = 'https://checkurl.phishtank.com/checkurl/';
const TIMEOUT_MS = 10_000;
const USER_AGENT = 'phishtank/scamshield-ai';

// ─── Helper ───────────────────────────────────────────────────────────────────

function now(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function buildFormBody(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

// ─── Adapter ──────────────────────────────────────────────────────────────────

export class PhishTankProvider implements IntelligenceProvider {
  readonly name = 'PhishTank';

  private readonly apiKey: string | null;

  constructor(apiKey?: string) {
    this.apiKey = apiKey ?? null;
  }

  async checkUrl(url: string): Promise<ProviderResult> {
    const retrievedAt = now();

    // ── Web platform guard ─────────────────────────────────────────────────
    // PhishTank has no CORS headers; requests from a browser will be blocked.
    if (Platform.OS === 'web') {
      return {
        providerName: this.name,
        status: 'unavailable',
        evidence: [],
        message:
          'PhishTank lookups are not available in the browser build due to CORS restrictions. ' +
          'Run the app on a physical device or simulator for full intelligence.',
        retrievedAt,
      };
    }

    // ── Build request ──────────────────────────────────────────────────────
    const params: Record<string, string> = {
      url,
      format: 'json',
    };
    if (this.apiKey) {
      params['app_key'] = this.apiKey;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': USER_AGENT,
        },
        body: buildFormBody(params),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        return {
          providerName: this.name,
          status: 'unavailable',
          evidence: [],
          message: `PhishTank returned HTTP ${response.status}. ` +
            (response.status === 509
              ? 'Rate limit exceeded — consider adding a PhishTank API key.'
              : 'Temporary server issue.'),
          retrievedAt,
        };
      }

      // ── Parse ────────────────────────────────────────────────────────────
      let data: PhishTankResponse;
      try {
        data = await response.json();
      } catch {
        return {
          providerName: this.name,
          status: 'error',
          evidence: [],
          message: 'PhishTank returned a non-JSON response.',
          retrievedAt,
        };
      }

      const r = data.results;

      // URL not in database at all
      if (!r || !r.in_database) {
        return {
          providerName: this.name,
          status: 'no_match',
          evidence: [],
          message: 'URL not found in PhishTank database.',
          retrievedAt,
        };
      }

      // URL is in the database — build evidence item
      const isValid = r.valid === true;
      const isVerified = r.verified === true;

      const evidence: EvidenceItem = {
        id: makeId('pt'),
        sourceName: this.name,
        sourceUrl: r.phish_detail_url ?? null,
        summary: isVerified && isValid
          ? `This URL has been community-verified as an active phishing site in PhishTank (ID ${r.phish_id ?? 'unknown'}).`
          : isValid === false
            ? `This URL was reported in PhishTank but community review marked it as a false positive (ID ${r.phish_id ?? 'unknown'}).`
            : `This URL appears in the PhishTank database (ID ${r.phish_id ?? 'unknown'}) but has not yet been verified.`,
        matchedEntity: url,
        matchType: 'exact',
        reportedAt: r.verified_at ?? null,
        retrievedAt,
        verification: isVerified ? 'verified' : 'unverified',
        // Only high confidence if both in_database AND valid AND verified
        confidence: isVerified && isValid ? 0.95 : isValid === false ? 0.1 : 0.5,
        confidenceReason: isVerified && isValid
          ? 'URL exactly matched a community-verified PhishTank record.'
          : isValid === false
            ? 'URL is in PhishTank but was marked as a false positive.'
            : 'URL is in PhishTank but verification is still pending.',
        limitations:
          'PhishTank only covers user-reported URLs. Absence of a match does not ' +
          'confirm the URL is safe. New phishing sites may not yet be reported.',
        threatCategory: 'phishing',
      };

      return {
        providerName: this.name,
        status: 'matched',
        evidence: [evidence],
        message: null,
        retrievedAt,
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error && err.name === 'AbortError';

      return {
        providerName: this.name,
        status: 'unavailable',
        evidence: [],
        message: isAbort
          ? 'PhishTank request timed out after 10 seconds.'
          : `PhishTank network error: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt,
      };
    }
  }
}
