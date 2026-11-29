/**
 * Intelligence Panel — Precision Threat Correlation Console
 *
 * Renders real-time threat intelligence cross-references in a structured
 * Linear/Vercel-inspired audit log layout.
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  MinusCircle,
  Search,
  ShieldAlert,
} from '@/components/icons';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Radius, Spacing } from '@/constants/theme';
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

function SectionHeader({ count }: { count?: number }) {
  const theme = useTheme();

  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionTitleGroup}>
        <Database size={13} color={theme.textTertiary} strokeWidth={2} />
        <ThemedText
          variant="labelBold"
          color="textTertiary"
          style={styles.sectionTitleText}
        >
          GLOBAL THREAT FEEDS
        </ThemedText>
      </View>
      {count !== undefined && (
        <ThemedText
          variant="caption"
          color="textTertiary"
          style={styles.monoMeta}
        >
          {count} {count === 1 ? 'SOURCE' : 'SOURCES'}
        </ThemedText>
      )}
    </View>
  );
}

/** A single verified/matched evidence audit row */
function EvidenceCard({
  item,
  isLast,
}: {
  item: EvidenceItem;
  isLast: boolean;
}) {
  const theme = useTheme();
  const [linkHovered, setLinkHovered] = useState(false);
  const isVerified = item.verification === 'verified';

  const openSource = () => {
    if (item.sourceUrl) {
      Linking.openURL(item.sourceUrl).catch(() => {
        /* ignore */
      });
    }
  };

  const matchLabel =
    item.matchType === 'exact'
      ? 'EXACT MATCH'
      : item.matchType === 'partial'
        ? 'PATTERN MATCH'
        : 'CONTEXTUAL';

  return (
    <View
      style={[
        styles.evidenceCard,
        {
          backgroundColor: theme.surface,
          borderLeftWidth: isVerified ? 3 : 0,
          borderLeftColor: isVerified ? theme.danger : 'transparent',
        },
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      {/* Header row: source identity + restrained inline classification */}
      <View style={styles.evidenceHeader}>
        <View style={styles.providerIdentity}>
          {isVerified ? (
            <ShieldAlert size={14} color={theme.danger} strokeWidth={2.2} />
          ) : (
            <Search size={14} color={theme.textSecondary} strokeWidth={2} />
          )}
          <ThemedText variant="bodySemibold" color="text">
            {item.sourceName}
          </ThemedText>
        </View>

        <View style={styles.inlineMetaRow}>
          {isVerified && (
            <View style={styles.inlineStatusItem}>
              <View style={[styles.statusDot, { backgroundColor: theme.danger }]} />
              <ThemedText
                variant="caption"
                style={[styles.monoStatus, { color: theme.dangerText }]}
              >
                THREAT CONFIRMED
              </ThemedText>
            </View>
          )}
          {isVerified && (
            <ThemedText variant="caption" color="textTertiary" style={styles.monoMeta}>
              ·
            </ThemedText>
          )}
          <ThemedText
            variant="caption"
            color={isVerified ? 'textSecondary' : 'textTertiary'}
            style={styles.monoStatus}
          >
            {matchLabel}
          </ThemedText>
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

      {/* Matched entity monospace box */}
      <View
        style={[
          styles.matchedEntityBox,
          {
            backgroundColor: theme.surfaceSecondary,
            borderColor: theme.border,
          },
        ]}
      >
        <ThemedText
          variant="code"
          color="text"
          style={styles.evidenceEntity}
          selectable
          numberOfLines={2}
        >
          {item.matchedEntity}
        </ThemedText>
      </View>

      {/* Footer: source link + timestamp */}
      <View style={styles.evidenceFooter}>
        {item.sourceUrl ? (
          <Pressable
            onPress={openSource}
            onHoverIn={() => setLinkHovered(true)}
            onHoverOut={() => setLinkHovered(false)}
            style={({ pressed }) => [
              styles.sourceLinkPressable,
              Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
              pressed && { opacity: 0.72 },
            ]}
            accessibilityRole="link"
            accessibilityLabel={`Open ${item.sourceName} report`}
          >
            <ThemedText
              variant="caption"
              style={[
                styles.sourceLink,
                {
                  color: linkHovered ? theme.accentText : theme.accent,
                  textDecorationLine: linkHovered ? 'underline' : 'none',
                },
              ]}
            >
              View database entry
            </ThemedText>
            <ExternalLink
              size={12}
              color={linkHovered ? theme.accentText : theme.accent}
              strokeWidth={2}
            />
          </Pressable>
        ) : (
          <View />
        )}
        {item.reportedAt && (
          <ThemedText
            variant="caption"
            color="textTertiary"
            style={styles.monoMeta}
          >
            Logged {formatDate(item.reportedAt)}
          </ThemedText>
        )}
      </View>

      {/* Limitations footnote */}
      {item.limitations ? (
        <View style={[styles.limitationRow, { borderTopColor: theme.borderSubtle }]}>
          <AlertTriangle size={12} color={theme.textTertiary} strokeWidth={2} />
          <ThemedText
            variant="caption"
            color="textTertiary"
            style={styles.limitations}
          >
            {item.limitations}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

/** Provider status row for clean / skipped / unavailable */
function ProviderStatusRow({
  pr,
  isLast,
}: {
  pr: ProviderResult;
  isLast: boolean;
}) {
  const theme = useTheme();

  const isIssue = pr.status === 'unavailable' || pr.status === 'error';
  const isNoMatch = pr.status === 'no_match';

  const iconColor = isIssue
    ? theme.warning
    : isNoMatch
      ? theme.safe
      : theme.textTertiary;

  const statusTextColor = isIssue
    ? theme.warningText
    : isNoMatch
      ? theme.safeText
      : theme.textTertiary;

  return (
    <View
      style={[
        styles.statusRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      <View style={styles.statusIconWrap}>
        {isIssue ? (
          <MinusCircle size={14} color={iconColor} strokeWidth={2} />
        ) : isNoMatch ? (
          <CheckCircle2 size={14} color={iconColor} strokeWidth={2.1} />
        ) : (
          <Database size={14} color={iconColor} strokeWidth={2} />
        )}
      </View>

      <View style={styles.statusContent}>
        <View style={styles.providerRowHeader}>
          <ThemedText variant="labelBold" color="text" style={styles.providerName}>
            {pr.providerName}
          </ThemedText>
          <ThemedText
            variant="caption"
            style={[styles.monoStatus, { color: statusTextColor }]}
          >
            {statusLabel(pr.status)}
          </ThemedText>
        </View>
        {pr.message ? (
          <ThemedText variant="caption" color="textTertiary" style={styles.providerMsg}>
            {pr.message}
          </ThemedText>
        ) : null}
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
        <SectionHeader />
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
            styles.loadingCard,
          ]}
        >
          <ActivityIndicator color={theme.accent} size="small" />
          <View style={styles.loadingCopy}>
            <ThemedText variant="labelBold" color="text">
              Querying Live Threat Feeds…
            </ThemedText>
            <ThemedText variant="caption" color="textSecondary">
              Cross-referencing extracted URLs and entities against external databases
            </ThemedText>
          </View>
        </View>
      </View>
    );
  }

  // Not-yet-started state (null)
  if (result === null) return null;

  // Providers not matched
  const otherProviders = result.providers.filter(
    (p) => p.status !== 'matched',
  );

  const hasAnyEvidence = result.evidence.length > 0;
  const totalCount = (result.evidence.length || 0) + (otherProviders.length || 0);

  return (
    <View style={styles.section}>
      <SectionHeader count={totalCount} />

      {/* Confirmed threat evidence audit rows */}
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

      {/* Provider telemetry audit table */}
      {otherProviders.length > 0 && (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View
            style={[
              styles.tableHeader,
              {
                backgroundColor: theme.surfaceSecondary,
                borderBottomColor: theme.border,
              },
            ]}
          >
            <ThemedText variant="caption" color="textTertiary" style={styles.tableHeaderText}>
              PROVIDER
            </ThemedText>
            <ThemedText variant="caption" color="textTertiary" style={styles.tableHeaderText}>
              STATUS
            </ThemedText>
          </View>

          {otherProviders.map((pr, i) => (
            <ProviderStatusRow
              key={`${pr.providerName}_${i}`}
              pr={pr}
              isLast={i === otherProviders.length - 1}
            />
          ))}
        </View>
      )}

      {/* Advisory disclaimer */}
      <ThemedText
        variant="caption"
        color="textTertiary"
        style={styles.disclaimer}
      >
        Verified records reflect indexed data from external threat intelligence providers. Clean status does not guarantee safety against novel zero-day threats.
      </ThemedText>
    </View>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function statusLabel(status: ProviderResult['status']): string {
  switch (status) {
    case 'no_match':      return 'Clean — No threat record';
    case 'not_performed': return 'Query skipped';
    case 'unavailable':   return 'Provider unavailable';
    case 'error':         return 'Query timed out';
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
    gap: Spacing.sp10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  sectionTitleText: {
    letterSpacing: 0.8,
    fontSize: 11,
  },
  monoMeta: {
    fontFamily: Fonts?.mono,
    fontSize: 11,
    letterSpacing: 0.2,
  },
  monoStatus: {
    fontFamily: Fonts?.mono,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp14,
    padding: Spacing.sp16,
  },
  loadingCopy: {
    flex: 1,
    gap: 2,
  },

  // Evidence card
  evidenceCard: {
    padding: Spacing.sp16,
    gap: Spacing.sp10,
  },
  evidenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
  },
  providerIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  inlineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    flexWrap: 'wrap',
  },
  inlineStatusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  evidenceSummary: {
    lineHeight: 20,
  },
  matchedEntityBox: {
    paddingHorizontal: Spacing.sp10,
    paddingVertical: Spacing.sp8,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  evidenceEntity: {
    fontSize: 12,
    lineHeight: 18,
  },
  evidenceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
    paddingTop: 2,
  },
  sourceLinkPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
    minHeight: 28,
  },
  sourceLink: {
    fontWeight: '600',
  },
  limitationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sp6,
    paddingTop: Spacing.sp8,
    borderTopWidth: 1,
  },
  limitations: {
    flex: 1,
    lineHeight: 16,
  },

  // Audit table header & provider status rows
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sp8,
    paddingHorizontal: Spacing.sp14,
    borderBottomWidth: 1,
  },
  tableHeaderText: {
    fontFamily: Fonts?.mono,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sp10,
    paddingVertical: Spacing.sp12,
    paddingHorizontal: Spacing.sp14,
  },
  statusIconWrap: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  statusContent: {
    flex: 1,
    gap: 3,
  },
  providerRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
  },
  providerName: {
    flexShrink: 1,
  },
  providerMsg: {
    lineHeight: 16,
  },
  disclaimer: {
    marginHorizontal: 2,
    lineHeight: 16,
  },
});
