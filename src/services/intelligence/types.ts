/**
 * Intelligence Service — Shared Types
 *
 * Every provider adapter returns results normalised to these interfaces.
 * The UI and the orchestrator only ever depend on these types; provider
 * internals are not exposed outside the `providers/` directory.
 */

// ─── Evidence item ────────────────────────────────────────────────────────────

export type MatchType = 'exact' | 'partial' | 'contextual';

export type VerificationStatus =
  | 'verified'      // Provider confirmed it is a live/real threat
  | 'unverified'    // Reported but not independently confirmed
  | 'unknown';      // Provider gives no verification signal

export type EvidenceItem = {
  /** Unique ID within this scan result (for React keys). */
  id: string;
  /** Human-readable provider name ("PhishTank", "Google Safe Browsing", …). */
  sourceName: string;
  /** Canonical URL of the evidence record, if available. */
  sourceUrl: string | null;
  /** Short (≤ 160 chars) factual summary. Must not invent details. */
  summary: string;
  /** The specific entity that matched (URL, domain, phone, …). */
  matchedEntity: string;
  /** How closely this record matches the submitted entity. */
  matchType: MatchType;
  /** When the report or record was published, ISO-8601 or null. */
  reportedAt: string | null;
  /** When this lookup was performed, ISO-8601. */
  retrievedAt: string;
  /** Verification status per the provider. */
  verification: VerificationStatus;
  /** 0–1 confidence; justified by concrete signals, not similarity score alone. */
  confidence: number;
  /** Human-readable explanation of what drove the confidence value. */
  confidenceReason: string;
  /** Known limitations of this evidence item. */
  limitations: string;
  /** Threat category label if the provider supplies one. */
  threatCategory: string | null;
};

// ─── Provider result ──────────────────────────────────────────────────────────

export type ProviderStatus =
  | 'matched'          // ≥ 1 evidence item returned
  | 'no_match'         // Lookup succeeded; entity not in database
  | 'not_performed'    // No applicable entities extracted; skipped
  | 'unavailable'      // Provider timeout / HTTP error / network failure
  | 'error';           // Unexpected runtime error

export type ProviderResult = {
  /** Which provider produced this result. */
  providerName: string;
  /** Final status — never omitted or left ambiguous. */
  status: ProviderStatus;
  /** Evidence items; non-empty only when status === 'matched'. */
  evidence: EvidenceItem[];
  /** Human-readable error or limitation message when status is not 'matched'. */
  message: string | null;
  /** ISO-8601 timestamp of the lookup. */
  retrievedAt: string;
};

// ─── Aggregated intelligence result ───────────────────────────────────────────

export type IntelligenceResult = {
  /** All provider results, including failures. */
  providers: ProviderResult[];
  /** De-duplicated, ranked evidence across all providers. */
  evidence: EvidenceItem[];
  /** ISO-8601 timestamp when orchestration finished. */
  completedAt: string;
};

// ─── Provider adapter interface ───────────────────────────────────────────────

export interface IntelligenceProvider {
  readonly name: string;
  /**
   * Look up a single URL.
   * Must never throw — internal errors must be returned as ProviderResult with
   * status 'unavailable' or 'error'.
   */
  checkUrl(url: string): Promise<ProviderResult>;
}
