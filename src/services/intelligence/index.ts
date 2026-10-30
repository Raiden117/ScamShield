/**
 * Intelligence Service — Orchestrator
 *
 * Coordinates entity extraction → provider lookups → deduplication → ranking.
 *
 * Key guarantees:
 *  - Individual provider failures never throw; they return status 'unavailable'.
 *  - A failed provider is NEVER treated as a clean bill of health.
 *  - All evidence is de-duplicated by (sourceName × matchedEntity × sourceUrl).
 *  - Evidence is ranked by the signals described in the spec.
 *  - The function is pure (no side effects); callers decide what to do with results.
 */

import { extractEntities } from '../entity-extractor';
import { OpenPhishProvider } from './providers/openphish';
import { GoogleSafeBrowsingProvider } from './providers/google-safe-browsing';
import type {
  EvidenceItem,
  IntelligenceProvider,
  IntelligenceResult,
  ProviderResult,
} from './types';

// ─── Provider registry ────────────────────────────────────────────────────────

/**
 * Build the active provider list from environment variables.
 *
 * Providers included:
 *  1. OpenPhish — zero credentials, fetches GitHub-mirrored feed.
 *  2. Google Safe Browsing — included only when the key is configured.
 *
 * To add future providers, register them here; no other file needs to change.
 */
function buildProviders(): IntelligenceProvider[] {
  const providers: IntelligenceProvider[] = [
    // Always included — no credentials required
    new OpenPhishProvider(),
  ];

  // Only add GSB when the key is present and non-placeholder
  const gsbKey = process.env.EXPO_PUBLIC_GOOGLE_SAFE_BROWSING_KEY ?? '';
  if (gsbKey && gsbKey !== 'your_google_safe_browsing_key_here') {
    providers.push(new GoogleSafeBrowsingProvider(gsbKey));
  }

  return providers;
}


// ─── Deduplication ────────────────────────────────────────────────────────────

/**
 * Two evidence items are considered duplicates when they share the same
 * source name AND matched entity AND (if both have a sourceUrl) the same URL.
 * The item with the higher confidence is kept.
 */
function deduplicateEvidence(items: EvidenceItem[]): EvidenceItem[] {
  const seen = new Map<string, EvidenceItem>();

  for (const item of items) {
    const key = [
      item.sourceName.toLowerCase(),
      item.matchedEntity.toLowerCase(),
      item.sourceUrl ?? '__no_url__',
    ].join('||');

    const existing = seen.get(key);
    if (!existing || item.confidence > existing.confidence) {
      seen.set(key, item);
    }
  }

  return [...seen.values()];
}

// ─── Ranking ──────────────────────────────────────────────────────────────────

/**
 * Score a single evidence item using the explainable signals from the spec.
 * Higher → surfaces first.
 */
function rankScore(item: EvidenceItem): number {
  let score = 0;

  // Match type
  if (item.matchType === 'exact') score += 40;
  else if (item.matchType === 'partial') score += 20;
  else score += 5; // contextual

  // Verification
  if (item.verification === 'verified') score += 30;
  else if (item.verification === 'unverified') score += 10;

  // Confidence (0–1) → up to 20 pts
  score += item.confidence * 20;

  // Recency: add up to 10 pts for items reported within the last year
  if (item.reportedAt) {
    const ageMs = Date.now() - new Date(item.reportedAt).getTime();
    const ageDays = ageMs / (1000 * 60 * 60 * 24);
    if (ageDays < 30) score += 10;
    else if (ageDays < 90) score += 7;
    else if (ageDays < 180) score += 4;
    else if (ageDays < 365) score += 2;
  }

  return score;
}

function sortEvidence(items: EvidenceItem[]): EvidenceItem[] {
  return [...items].sort((a, b) => rankScore(b) - rankScore(a));
}

// ─── Public API ───────────────────────────────────────────────────────────────

export type { IntelligenceResult, EvidenceItem, ProviderResult };

/**
 * Run all intelligence providers against the extracted entities from `text`.
 *
 * @param text  Raw message text (may come from manual input or OCR).
 * @returns     Aggregated, de-duplicated, ranked intelligence result.
 */
export async function runIntelligence(text: string): Promise<IntelligenceResult> {
  const entities = extractEntities(text);
  const providers = buildProviders();

  // Only check URLs — OpenPhish and Google Safe Browsing both operate on URLs.
  // When phone/IP providers land, add their entity types here.
  const urlsToCheck = entities.urls;

  const providerResults: ProviderResult[] = [];

  // Run all provider × URL combinations concurrently.
  // Each provider.checkUrl is already guaranteed not to throw.
  const tasks: Promise<void>[] = [];

  for (const provider of providers) {
    if (urlsToCheck.length === 0) {
      providerResults.push({
        providerName: provider.name,
        status: 'not_performed',
        evidence: [],
        message: 'No URLs found in the submitted text.',
        retrievedAt: new Date().toISOString(),
      });
      continue;
    }

    for (const url of urlsToCheck) {
      tasks.push(
        provider.checkUrl(url).then((result) => {
          providerResults.push(result);
        }),
      );
    }
  }

  await Promise.all(tasks);

  // Flatten, dedup, and rank
  const allEvidence = providerResults.flatMap((r) => r.evidence);
  const dedupedEvidence = deduplicateEvidence(allEvidence);
  const rankedEvidence = sortEvidence(dedupedEvidence);

  return {
    providers: providerResults,
    evidence: rankedEvidence,
    completedAt: new Date().toISOString(),
  };
}
