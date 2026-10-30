/**
 * Intelligence Panel
 *
 * Renders the live scam intelligence results below the existing Findings
 * section.  It is completely self-contained — it accepts a prop and renders;
 * it never imports from the parent screen or calls any service itself.
 *
 * Layout:
 *  ┌─────────────────────────────────┐
 *  │ LIVE INTELLIGENCE  (section hdr)│
 *  │ ┌─────────────────────────────┐ │
 *  │ │ [PhishTank] ✓ Verified      │ │
 *  │ │ Short summary               │ │
 *  │ │ Source URL ↗  • Oct 14 2026 │ │
 *  │ └─────────────────────────────┘ │
 *  │ ┌─────────────────────────────┐ │
 *  │ │ PhishTank   No match found  │ │  ← graceful no-match state
 *  │ └─────────────────────────────┘ │
 *  └─────────────────────────────────┘
 */

import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  Radius,
  Spacing,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type {
  EvidenceItem,
  IntelligenceResult,
  ProviderResult,
} from '@/services/intelligence/types';

// ─── Props ────────────────────────────────────────────────────────────────────

export type IntelligencePanelProps = {
  /** null = not yet started; undefined = loading */
  result: IntelligenceResult | null | undefined;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: string }) {
  return (
    <ThemedText
      variant="label"
      color="textTertiary"
      style={styles.sectionLabel}
    >
      {children}
    </ThemedText>
  );
}

/** Small pill showing match-type or verification */
function Tag({
  label,
  variant,
}: {
  label: string;
  variant: 'good' | 'warn' | 'neutral';
}) {
  const theme = useTheme();
  const bg =
    variant === 'good'
      ? theme.safeSurface
      : variant === 'warn'
        ? theme.dangerSurface
        : theme.surfaceSecondary;
  const fg =
    variant === 'good'
      ? theme.safe
      : variant === 'warn'
        ? theme.danger
        : theme.textSecondary;

  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <ThemedText variant="caption" style={{ color: fg }}>
        {label}
      </ThemedText>
    </View>
  );
}

/** A single evidence card */
function EvidenceCard({
  item,
  isLast,
}: {
  item: EvidenceItem;
  isLast: boolean;
}) {
  const theme = useTheme();
  const isVerified = item.verification === 'verified';

  const openSource = () => {
    if (item.sourceUrl) {
      Linking.openURL(item.sourceUrl).catch(() => {
        /* ignore */
      });
    }
  };

  return (
    <View style={[styles.evidenceCard, { borderColor: theme.border }, !isLast && { borderBottomWidth: 1 }]}>
      {/* Header row: source + tags */}
      <View style={styles.evidenceHeader}>
        <ThemedText variant="labelBold" color="text">
          {item.sourceName}
        </ThemedText>
        <View style={styles.tagRow}>
          {isVerified && <Tag label="✓ Verified" variant="warn" />}
          {item.matchType === 'exact' && (
            <Tag label="Exact match" variant={isVerified ? 'warn' : 'neutral'} />
          )}
          {item.matchType === 'partial' && (
            <Tag label="Partial match" variant="neutral" />
          )}
        </View>
      </View>

      {/* Summary */}
      <ThemedText
        variant="label"
        color="textSecondary"
        style={styles.evidenceSummary}
      >
        {item.summary}
      </ThemedText>

      {/* Matched entity */}
      <ThemedText
        variant="caption"
        color="textTertiary"
        style={styles.evidenceEntity}
        numberOfLines={1}
      >
        {item.matchedEntity}
      </ThemedText>

      {/* Footer: source link + date */}
      <View style={styles.evidenceFooter}>
        {item.sourceUrl ? (
          <Pressable
            onPress={openSource}
            accessibilityRole="link"
            accessibilityLabel={`Open ${item.sourceName} report`}
          >
            <ThemedText variant="caption" color="textTertiary" style={styles.sourceLink}>
              View report ↗
            </ThemedText>
          </Pressable>
        ) : (
          <View />
        )}
        {item.reportedAt && (
          <ThemedText variant="caption" color="textTertiary">
            {formatDate(item.reportedAt)}
          </ThemedText>
        )}
      </View>

      {/* Limitations footnote */}
      <ThemedText
        variant="caption"
        color="textTertiary"
        style={styles.limitations}
      >
        ⚠ {item.limitations}
      </ThemedText>
    </View>
  );
}

/** Provider status row for no-match / unavailable / not_performed */
function ProviderStatusRow({ pr }: { pr: ProviderResult }) {
  const theme = useTheme();

  const icon =
    pr.status === 'unavailable' || pr.status === 'error'
      ? '✗'
      : pr.status === 'no_match'
        ? '○'
        : '–';

  const color =
    pr.status === 'unavailable' || pr.status === 'error'
      ? theme.warning
      : theme.textTertiary;

  return (
    <View style={[styles.statusRow, { borderColor: theme.border }]}>
      <ThemedText variant="labelBold" style={{ color }}>
        {icon}
      </ThemedText>
      <View style={styles.statusContent}>
        <ThemedText variant="label" color="text">
          {pr.providerName}
        </ThemedText>
        <ThemedText variant="caption" color="textTertiary">
          {statusLabel(pr.status)}
          {pr.message ? ` — ${pr.message}` : ''}
        </ThemedText>
      </View>
    </View>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────

export function IntelligencePanel({ result }: IntelligencePanelProps) {
  const theme = useTheme();

  // Loading state (undefined)
  if (result === undefined) {
    return (
      <View style={styles.section}>
        <SectionLabel>LIVE INTELLIGENCE</SectionLabel>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
            styles.loadingCard,
          ]}
        >
          <ActivityIndicator color={theme.accent} size="small" />
          <ThemedText variant="label" color="textSecondary">
            Checking threat databases…
          </ThemedText>
        </View>
      </View>
    );
  }

  // Not-yet-started state (null)
  if (result === null) return null;

  // Separate providers: those with evidence vs those with a status row
  const otherProviders = result.providers.filter(
    (p) => p.status !== 'matched',
  );

  const hasAnyEvidence = result.evidence.length > 0;

  return (
    <View style={styles.section}>
      <SectionLabel>LIVE INTELLIGENCE</SectionLabel>

      {/* Evidence cards */}
      {hasAnyEvidence && (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {result.evidence.map((item, i) => (
            <EvidenceCard
              key={item.id}
              item={item}
              isLast={i === result.evidence.length - 1}
            />
          ))}
        </View>
      )}

      {/* Provider status rows for non-matched providers */}
      {otherProviders.length > 0 && (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
            styles.statusCard,
          ]}
        >
          {otherProviders.map((pr, i) => (
            <ProviderStatusRow key={`${pr.providerName}_${i}`} pr={pr} />
          ))}
        </View>
      )}

      {/* Disclaimer */}
      <ThemedText
        variant="caption"
        color="textTertiary"
        style={styles.disclaimer}
      >
        Intelligence data is sourced from third-party databases. Absence of a
        match does not confirm a message is safe.
      </ThemedText>
    </View>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function statusLabel(status: ProviderResult['status']): string {
  switch (status) {
    case 'no_match':      return 'No match found';
    case 'not_performed': return 'Search not performed';
    case 'unavailable':   return 'Search unavailable';
    case 'error':         return 'Search failed';
    default:              return status;
  }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  section: {
    gap: Spacing.sp8,
  },
  sectionLabel: {
    letterSpacing: 0.8,
    marginLeft: Spacing.sp4,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp12,
    padding: Spacing.sp16,
  },
  statusCard: {
    gap: 0,
  },

  // Evidence card
  evidenceCard: {
    padding: Spacing.sp16,
    gap: Spacing.sp8,
  },
  evidenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
  },
  tagRow: {
    flexDirection: 'row',
    gap: Spacing.sp4,
    flexWrap: 'wrap',
  },
  tag: {
    paddingHorizontal: Spacing.sp6,
    paddingVertical: Spacing.sp2,
    borderRadius: Radius.sm,
  },
  evidenceSummary: {
    lineHeight: 19,
  },
  evidenceEntity: {
    fontStyle: 'italic',
  },
  evidenceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.sp4,
  },
  sourceLink: {
    textDecorationLine: 'underline',
  },
  limitations: {
    lineHeight: 17,
    fontStyle: 'italic',
  },

  // Provider status row
  statusRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sp12,
    padding: Spacing.sp14,
    borderBottomWidth: 1,
  },
  statusContent: {
    flex: 1,
    gap: Spacing.sp2,
  },

  disclaimer: {
    marginHorizontal: Spacing.sp4,
    lineHeight: 17,
    fontStyle: 'italic',
  },
});
