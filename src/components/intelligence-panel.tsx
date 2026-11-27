/**
 * Intelligence Panel — Precision Threat Correlation Console
 *
 * Renders real-time threat intelligence cross-references.
 * Adheres strictly to Linear/Raycast design principles:
 * - High-precision typography & monospace indicators
 * - Purposeful Lucide icons (no emojis)
 * - Restrained status colors & micro-details
 */

import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Database,
  Search,
  CircleAlert,
  MinusCircle,
} from '@/components/icons';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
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
        <View style={[styles.countBadge, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
          <ThemedText variant="caption" color="textSecondary" style={{ fontWeight: '600', fontSize: 10 }}>
            {count} {count === 1 ? 'SOURCE' : 'SOURCES'}
          </ThemedText>
        </View>
      )}
    </View>
  );
}

/** Small status pill */
function StatusPill({
  label,
  variant,
  icon: Icon,
}: {
  label: string;
  variant: 'good' | 'warn' | 'neutral';
  icon?: any;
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
    <View style={[styles.tag, { backgroundColor: bg, borderColor: fg + '30' }]}>
      {Icon && <Icon size={11} color={fg} strokeWidth={2.2} style={{ marginRight: 3 }} />}
      <ThemedText variant="caption" style={{ color: fg, fontWeight: '600', fontSize: 11 }}>
        {label}
      </ThemedText>
    </View>
  );
}

/** A single verified evidence card */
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
    <View
      style={[
        styles.evidenceCard,
        {
          borderColor: isVerified ? theme.danger + '33' : theme.border,
          backgroundColor: theme.surface,
        },
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      {/* Header row: source name + tags */}
      <View style={styles.evidenceHeader}>
        <View style={styles.providerIdentity}>
          <View
            style={[
              styles.providerIconBadge,
              { backgroundColor: isVerified ? theme.dangerSurface : theme.surfaceSecondary },
            ]}
          >
            {isVerified ? (
              <ShieldAlert size={14} color={theme.danger} strokeWidth={2.2} />
            ) : (
              <Search size={14} color={theme.textSecondary} strokeWidth={2} />
            )}
          </View>
          <ThemedText variant="bodySemibold" color="text">
            {item.sourceName}
          </ThemedText>
        </View>

        <View style={styles.tagRow}>
          {isVerified && (
            <StatusPill label="Threat Confirmed" variant="warn" icon={CircleAlert} />
          )}
          {item.matchType === 'exact' && (
            <StatusPill label="Exact Match" variant={isVerified ? 'warn' : 'neutral'} />
          )}
          {item.matchType === 'partial' && (
            <StatusPill label="Pattern Match" variant="neutral" />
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

      {/* Matched entity monospace badge */}
      <View style={[styles.matchedEntityBox, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
        <ThemedText
          variant="code"
          color="text"
          style={styles.evidenceEntity}
          numberOfLines={1}
        >
          {item.matchedEntity}
        </ThemedText>
      </View>

      {/* Footer: source link + timestamp */}
      <View style={styles.evidenceFooter}>
        {item.sourceUrl ? (
          <Pressable
            onPress={openSource}
            style={styles.sourceLinkPressable}
            accessibilityRole="link"
            accessibilityLabel={`Open ${item.sourceName} report`}
          >
            <ThemedText variant="caption" color="accent" style={styles.sourceLink}>
              View database entry
            </ThemedText>
            <ExternalLink size={12} color={theme.accent} strokeWidth={2} />
          </Pressable>
        ) : (
          <View />
        )}
        {item.reportedAt && (
          <ThemedText variant="caption" color="textTertiary">
            Logged {formatDate(item.reportedAt)}
          </ThemedText>
        )}
      </View>

      {/* Limitations footnote */}
      {item.limitations ? (
        <View style={styles.limitationRow}>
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

/** Provider status row for no-match / clean / unavailable */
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

  return (
    <View
      style={[
        styles.statusRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      <View
        style={[
          styles.statusIconWrap,
          {
            backgroundColor: isIssue
              ? theme.warningSurface
              : isNoMatch
                ? theme.safeSurface
                : theme.surfaceSecondary,
          },
        ]}
      >
        {isIssue ? (
          <MinusCircle size={13} color={iconColor} strokeWidth={2} />
        ) : isNoMatch ? (
          <CheckCircle2 size={13} color={iconColor} strokeWidth={2.2} />
        ) : (
          <Database size={13} color={iconColor} strokeWidth={2} />
        )}
      </View>

      <View style={styles.statusContent}>
        <View style={styles.providerRowHeader}>
          <ThemedText variant="labelBold" color="text">
            {pr.providerName}
          </ThemedText>
          <ThemedText
            variant="caption"
            style={{
              color: isIssue ? theme.warning : theme.textSecondary,
              fontWeight: '500',
            }}
          >
            {statusLabel(pr.status)}
          </ThemedText>
        </View>
        {pr.message ? (
          <ThemedText variant="caption" color="textTertiary">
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
          <View style={{ gap: 2 }}>
            <ThemedText variant="labelBold" color="text">
              Querying Live Threat Feeds…
            </ThemedText>
            <ThemedText variant="caption" color="textSecondary">
              Cross-referencing URL and entity records against active threat databases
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

      {/* Confirmed threat evidence cards */}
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

      {/* Provider telemetry status rows */}
      {otherProviders.length > 0 && (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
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
        Verified records reflect indexed data from external threat intelligence providers. Clean status does not guarantee absolute safety against novel zero-day threats.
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
    marginTop: Spacing.sp4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sp4,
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
  countBadge: {
    paddingHorizontal: Spacing.sp6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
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
  providerIconBadge: {
    width: 24,
    height: 24,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    gap: Spacing.sp6,
    flexWrap: 'wrap',
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sp8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  evidenceSummary: {
    lineHeight: 20,
  },
  matchedEntityBox: {
    paddingHorizontal: Spacing.sp10,
    paddingVertical: Spacing.sp6,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  evidenceEntity: {
    fontSize: 12,
  },
  evidenceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sourceLinkPressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
  },
  sourceLink: {
    fontWeight: '600',
  },
  limitationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sp6,
    paddingTop: Spacing.sp4,
  },
  limitations: {
    flex: 1,
    lineHeight: 16,
  },

  // Provider status row
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp12,
    paddingVertical: Spacing.sp12,
    paddingHorizontal: Spacing.sp16,
  },
  statusIconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusContent: {
    flex: 1,
    gap: 2,
  },
  providerRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  disclaimer: {
    marginHorizontal: Spacing.sp4,
    lineHeight: 17,
  },
});
