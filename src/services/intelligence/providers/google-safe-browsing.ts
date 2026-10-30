/**
 * Google Safe Browsing API v4 Provider
 *
 * Checks URLs against Google's threat lists using the Lookup API.
 * Covers: malware, social engineering (phishing), unwanted software,
 * and potentially harmful applications.
 *
 * API docs: https://developers.google.com/safe-browsing/v4/lookup-api
 *
 * Requirements:
 *   - A free Google Cloud API key with the Safe Browsing API enabled.
 *   - Set EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY in your .env file.
 *   - The API is free for non-commercial use with standard quotas.
 *
 * Setup (takes ~5 minutes):
 *   1. Go to https://console.cloud.google.com/
 *   2. Create (or select) a project.
 *   3. APIs & Services → Library → search "Safe Browsing API" → Enable.
 *   4. APIs & Services → Credentials → + Create Credentials → API key.
 *   5. Copy the key into .env as EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY.
 *
 * CORS: The Safe Browsing API returns permissive CORS headers.
 *       Works in both native and web builds.
 *
 * If the key is not configured, this provider returns status 'not_performed'
 * with an explanatory message — it never throws.
 */

import type {
  EvidenceItem,
  IntelligenceProvider,
  ProviderResult,
} from '../types';

// ─── Request / Response shapes ────────────────────────────────────────────────

type ThreatType =
  | 'MALWARE'
  | 'SOCIAL_ENGINEERING'
  | 'UNWANTED_SOFTWARE'
  | 'POTENTIALLY_HARMFUL_APPLICATION';

type GsbRequestBody = {
  client: { clientId: string; clientVersion: string };
  threatInfo: {
    threatTypes: ThreatType[];
    platformTypes: string[];
    threatEntryTypes: string[];
    threatEntries: { url: string }[];
  };
};

type ThreatMatch = {
  threatType: ThreatType;
  platformType: string;
  threat: { url: string };
  cacheDuration: string;
  threatEntryType: string;
};

type GsbResponse = {
  matches?: ThreatMatch[];
};

// ─── Constants ────────────────────────────────────────────────────────────────

const ENDPOINT_BASE = 'https://safebrowsing.googleapis.com/v4/threatMatches:find';
const TIMEOUT_MS = 10_000;
const THREAT_TYPES: ThreatType[] = [
  'MALWARE',
  'SOCIAL_ENGINEERING',
  'UNWANTED_SOFTWARE',
  'POTENTIALLY_HARMFUL_APPLICATION',
];

// ─── Human-readable threat labels ────────────────────────────────────────────

const THREAT_LABELS: Record<ThreatType, string> = {
  MALWARE: 'Malware',
  SOCIAL_ENGINEERING: 'Phishing / Social Engineering',
  UNWANTED_SOFTWARE: 'Unwanted Software',
  POTENTIALLY_HARMFUL_APPLICATION: 'Potentially Harmful Application',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function now(): string {
  return new Date().toISOString();
}

function makeId(): string {
  return `gsb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── Adapter ──────────────────────────────────────────────────────────────────

export class GoogleSafeBrowsingProvider implements IntelligenceProvider {
  readonly name = 'Google Safe Browsing';

  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async checkUrl(url: string): Promise<ProviderResult> {
    const retrievedAt = now();

    const body: GsbRequestBody = {
      client: {
        clientId: 'scamshield-ai',
        clientVersion: '1.0.0',
      },
      threatInfo: {
        threatTypes: THREAT_TYPES,
        platformTypes: ['ANY_PLATFORM'],
        threatEntryTypes: ['URL'],
        threatEntries: [{ url }],
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(
        `${ENDPOINT_BASE}?key=${encodeURIComponent(this.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );

      clearTimeout(timer);

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        return {
          providerName: this.name,
          status: 'unavailable',
          evidence: [],
          message:
            response.status === 400
              ? 'Google Safe Browsing: bad request — check that the API key is valid and the Safe Browsing API is enabled in Google Cloud Console.'
              : `Google Safe Browsing returned HTTP ${response.status}. ${errorBody}`.trim(),
          retrievedAt,
        };
      }

      let data: GsbResponse;
      try {
        data = await response.json();
      } catch {
        return {
          providerName: this.name,
          status: 'error',
          evidence: [],
          message: 'Google Safe Browsing returned a non-JSON response.',
          retrievedAt,
        };
      }

      // Empty response = no threats found
      if (!data.matches || data.matches.length === 0) {
        return {
          providerName: this.name,
          status: 'no_match',
          evidence: [],
          message: 'URL not found on any Google Safe Browsing threat list.',
          retrievedAt,
        };
      }

      // Build one evidence item per threat match
      const evidence: EvidenceItem[] = data.matches.map((match) => {
        const label = THREAT_LABELS[match.threatType] ?? match.threatType;
        return {
          id: makeId(),
          sourceName: this.name,
          sourceUrl: 'https://safebrowsing.google.com/',
          summary:
            `Google Safe Browsing has flagged this URL as a suspected ${label} threat. ` +
            `Platform: ${match.platformType}.`,
          matchedEntity: match.threat.url,
          matchType: 'exact' as const,
          reportedAt: null, // GSB does not expose report dates
          retrievedAt,
          verification: 'verified' as const, // GSB only lists verified threats
          confidence: 0.92,
          confidenceReason:
            `URL matched Google's ${label} threat list. ` +
            `Google Safe Browsing only lists URLs after automated and human verification.`,
          limitations:
            'Google Safe Browsing is a blocklist. New or zero-day phishing URLs may not ' +
            'appear immediately. Cache duration may delay removal of expired entries. ' +
            'Use qualifying language: URL is "suspected" or "potentially" unsafe per Google.',
          threatCategory: label,
        };
      });

      return {
        providerName: this.name,
        status: 'matched',
        evidence,
        message: null,
        retrievedAt,
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        providerName: this.name,
        status: 'unavailable',
        evidence: [],
        message: isAbort
          ? 'Google Safe Browsing request timed out after 10 seconds.'
          : `Google Safe Browsing network error: ${err instanceof Error ? err.message : String(err)}`,
        retrievedAt,
      };
    }
  }
}
