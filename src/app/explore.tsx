import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Search,
  Trash2,
  FileText,
  Filter,
  CheckCircle2,
  ArrowRight,
  Shield,
  Layers,
} from '@/components/icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { HistoryItem, useHistory } from '@/hooks/use-history';
import {
  MaxContentWidth,
  Radius,
  ScreenPadding,
  Spacing,
} from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// ─── Types ───────────────────────────────────────────────────────────────────

type RiskLevel = 'safe' | 'warning' | 'danger';
type FilterType = 'all' | 'danger' | 'warning' | 'safe';

// ─── Risk Indicator ──────────────────────────────────────────────────────────

function RiskPill({
  color,
  level,
}: {
  color: RiskLevel;
  level: string;
}) {
  const theme = useTheme();
  const bg = (theme as any)[`${color}Surface`] ?? theme.surfaceSecondary;
  const fg = (theme as any)[color] ?? theme.accent;

  const IconComponent =
    color === 'danger'
      ? ShieldAlert
      : color === 'warning'
        ? AlertTriangle
        : ShieldCheck;

  return (
    <View style={[styles.pill, { backgroundColor: bg, borderColor: fg + '33' }]}>
      <IconComponent size={12} color={fg} strokeWidth={2.2} />
      <ThemedText variant="caption" style={{ color: fg, fontWeight: '700', letterSpacing: 0.2 }}>
        {level.toUpperCase()}
      </ThemedText>
    </View>
  );
}

function ScoreBadge({ color, score }: { color: RiskLevel; score: number }) {
  const theme = useTheme();
  const fg = (theme as any)[color] as string;
  const bg = (theme as any)[`${color}Surface`] ?? theme.surfaceSecondary;

  return (
    <View style={[styles.scoreBadge, { borderColor: fg + '44', backgroundColor: bg }]}>
      <ThemedText variant="labelBold" style={{ color: fg }}>
        {score}
      </ThemedText>
    </View>
  );
}

// ─── History Row ─────────────────────────────────────────────────────────────

function HistoryCard({
  item,
  onDelete,
}: {
  item: HistoryItem;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const riskColor = item.color as RiskLevel;
  const borderHighlight =
    riskColor === 'danger'
      ? theme.danger + '33'
      : riskColor === 'warning'
        ? theme.warning + '33'
        : theme.border;

  const findingsCount = item.insights?.length ?? 0;

  return (
    <View style={[styles.historyCard, { backgroundColor: theme.surface, borderColor: borderHighlight }]}>
      {/* Top Header Row */}
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardHeaderLeft}>
          <ScoreBadge color={riskColor} score={item.score} />
          <RiskPill color={riskColor} level={item.level} />
        </View>

        <View style={styles.cardHeaderRight}>
          <View style={styles.dateGroup}>
            <Clock size={11} color={theme.textTertiary} strokeWidth={2} />
            <ThemedText variant="caption" color="textTertiary">
              {item.date}
            </ThemedText>
          </View>

          <Pressable
            onPress={onDelete}
            style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.6 }]}
            accessibilityLabel="Delete entry"
            accessibilityRole="button"
          >
            <Trash2 size={13} color={theme.textTertiary} strokeWidth={1.8} />
          </Pressable>
        </View>
      </View>

      {/* Payload snippet */}
      <View style={[styles.payloadContainer, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
        <ThemedText
          variant="label"
          color="textSecondary"
          numberOfLines={2}
          style={styles.payloadText}
        >
          {item.text}
        </ThemedText>
      </View>

      {/* Footer Info */}
      <View style={styles.cardFooter}>
        <View style={styles.findingsPill}>
          <FileText size={11} color={theme.textTertiary} strokeWidth={2} />
          <ThemedText variant="caption" color="textTertiary">
            {findingsCount} {findingsCount === 1 ? 'threat signal' : 'threat signals'} recorded
          </ThemedText>
        </View>
        <ThemedText variant="caption" color="textTertiary" style={{ fontStyle: 'italic' }}>
          Threat Index: {item.score}/100
        </ThemedText>
      </View>
    </View>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState() {
  const theme = useTheme();
  const router = useRouter();

  return (
    <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={[styles.emptyIconRing, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
        <Shield size={24} color={theme.accent} strokeWidth={1.8} />
      </View>
      <ThemedText variant="heading" color="text" style={styles.emptyTitle}>
        No Audit Records Found
      </ThemedText>
      <ThemedText variant="body" color="textSecondary" style={styles.emptyDesc}>
        Inspected communications, malicious URLs, and scanned images will be logged here with complete threat vectors.
      </ThemedText>
      <Pressable
        onPress={() => router.push('/')}
        style={({ pressed }) => [
          styles.emptyActionBtn,
          { backgroundColor: theme.accent },
          pressed && { opacity: 0.8 },
        ]}
        accessibilityRole="button"
      >
        <ThemedText variant="bodySemibold" style={styles.emptyActionText}>
          Run Your First Inspection
        </ThemedText>
        <ArrowRight size={15} color="#070A12" strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const theme = useTheme();
  const { history, isLoading, clearHistory, removeHistoryItem } = useHistory();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');

  // Telemetry counts
  const stats = useMemo(() => {
    let threats = 0;
    let warnings = 0;
    let safe = 0;
    for (const item of history) {
      if (item.color === 'danger') threats++;
      else if (item.color === 'warning') warnings++;
      else safe++;
    }
    return { threats, warnings, safe, total: history.length };
  }, [history]);

  // Filtered history list
  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      // Filter by category
      if (activeFilter !== 'all' && item.color !== activeFilter) {
        return false;
      }
      // Filter by search query
      if (searchQuery.trim().length > 0) {
        const query = searchQuery.toLowerCase();
        const matchesText = item.text.toLowerCase().includes(query);
        const matchesLevel = item.level.toLowerCase().includes(query);
        return matchesText || matchesLevel;
      }
      return true;
    });
  }, [history, activeFilter, searchQuery]);

  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ─ Header & Audit Title ─────────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <View style={styles.headerTitleGroup}>
                <ThemedText variant="caption" color="textTertiary" style={styles.headerBadge}>
                  SECURITY AUDIT LOG
                </ThemedText>
                <ThemedText variant="title" color="text" style={styles.headerTitle}>
                  Scan History
                </ThemedText>
              </View>

              {history.length > 0 && (
                <Pressable
                  onPress={clearHistory}
                  style={({ pressed }) => [
                    styles.clearAllBtn,
                    { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityLabel="Clear all history entries"
                  accessibilityRole="button"
                >
                  <Trash2 size={13} color={theme.danger} strokeWidth={2} />
                  <ThemedText variant="caption" style={{ color: theme.danger, fontWeight: '600' }}>
                    Purge All
                  </ThemedText>
                </Pressable>
              )}
            </View>

            <ThemedText variant="body" color="textSecondary" style={styles.headerSub}>
              Immutable record of threat evaluations, risk ratings, and extraction history.
            </ThemedText>
          </View>

          {/* ─ Telemetry Stats Grid (if items exist) ────────────── */}
          {history.length > 0 && (
            <View style={styles.statsGrid}>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <ThemedText variant="caption" color="textTertiary">
                  TOTAL SCANS
                </ThemedText>
                <ThemedText variant="title" color="text">
                  {stats.total}
                </ThemedText>
              </View>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.danger + '33' }]}>
                <ThemedText variant="caption" color="textTertiary">
                  THREATS
                </ThemedText>
                <ThemedText variant="title" style={{ color: theme.danger }}>
                  {stats.threats}
                </ThemedText>
              </View>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.warning + '33' }]}>
                <ThemedText variant="caption" color="textTertiary">
                  SUSPICIOUS
                </ThemedText>
                <ThemedText variant="title" style={{ color: theme.warning }}>
                  {stats.warnings}
                </ThemedText>
              </View>
              <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.safe + '33' }]}>
                <ThemedText variant="caption" color="textTertiary">
                  SAFE
                </ThemedText>
                <ThemedText variant="title" style={{ color: theme.safe }}>
                  {stats.safe}
                </ThemedText>
              </View>
            </View>
          )}

          {/* ─ Search & Filter Bar ─────────────────────────────── */}
          {history.length > 0 && (
            <View style={styles.filterSection}>
              {/* Search Box */}
              <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Search size={14} color={theme.textTertiary} strokeWidth={2} />
                <TextInput
                  style={[styles.searchInput, { color: theme.text }]}
                  placeholder="Search payload keywords, domains, URLs..."
                  placeholderTextColor={theme.textTertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 && (
                  <Pressable onPress={() => setSearchQuery('')} style={styles.searchClear}>
                    <ThemedText variant="caption" color="textTertiary">
                      ✕
                    </ThemedText>
                  </Pressable>
                )}
              </View>

              {/* Filter Chips */}
              <View style={styles.filterChipsRow}>
                {(
                  [
                    { id: 'all', label: 'All Scans' },
                    { id: 'danger', label: 'Threats Only' },
                    { id: 'warning', label: 'Suspicious' },
                    { id: 'safe', label: 'Clean' },
                  ] as const
                ).map((f) => (
                  <Pressable
                    key={f.id}
                    onPress={() => setActiveFilter(f.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor:
                          activeFilter === f.id
                            ? theme.surfaceElevated
                            : theme.surfaceSecondary,
                        borderColor:
                          activeFilter === f.id
                            ? theme.accent
                            : theme.border,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="caption"
                      style={{
                        color:
                          activeFilter === f.id
                            ? theme.accent
                            : theme.textSecondary,
                        fontWeight: '600',
                      }}
                    >
                      {f.label}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* ─ Body Content ────────────────────────────────────── */}
          {isLoading ? (
            <View style={styles.loadingWrapper}>
              <ActivityIndicator color={theme.accent} size="large" />
              <ThemedText variant="label" color="textSecondary" style={{ marginTop: 12 }}>
                Accessing local audit ledger…
              </ThemedText>
            </View>
          ) : history.length === 0 ? (
            <EmptyState />
          ) : filteredHistory.length === 0 ? (
            <View style={[styles.noMatchCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <ThemedText variant="labelBold" color="text">
                No matching scan records
              </ThemedText>
              <ThemedText variant="caption" color="textSecondary">
                Try refining your keyword query or filter selection.
              </ThemedText>
            </View>
          ) : (
            <View style={styles.listContainer}>
              {filteredHistory.map((item) => (
                <HistoryCard
                  key={item.id}
                  item={item}
                  onDelete={() => removeHistoryItem(item.id)}
                />
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  scroll: {
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.sp20,
    paddingBottom: Spacing.sp64 + Spacing.sp40,
    gap: Spacing.sp16,
  },

  // Header
  header: {
    gap: Spacing.sp8,
    marginBottom: Spacing.sp4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleGroup: {
    gap: 2,
  },
  headerBadge: {
    letterSpacing: 0.8,
    fontSize: 10,
    fontWeight: '700',
  },
  headerTitle: {
    letterSpacing: -0.4,
    fontWeight: '700',
  },
  headerSub: {
    lineHeight: 21,
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingVertical: Spacing.sp6,
    paddingHorizontal: Spacing.sp10,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },

  // Telemetry Grid
  statsGrid: {
    flexDirection: 'row',
    gap: Spacing.sp8,
  },
  statCard: {
    flex: 1,
    padding: Spacing.sp12,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 2,
  },

  // Search & Filter
  filterSection: {
    gap: Spacing.sp10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sp12,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.sp8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
  },
  searchClear: {
    padding: Spacing.sp4,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: Spacing.sp6,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: Spacing.sp10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },

  // List
  listContainer: {
    gap: Spacing.sp12,
  },
  historyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.sp16,
    gap: Spacing.sp12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
  },
  scoreBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
    paddingHorizontal: Spacing.sp8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp12,
  },
  dateGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
  },
  deleteBtn: {
    padding: Spacing.sp4,
  },
  payloadContainer: {
    padding: Spacing.sp10,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  payloadText: {
    lineHeight: 19,
    fontSize: 13,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  findingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
  },

  // Loading
  loadingWrapper: {
    paddingVertical: Spacing.sp64,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Empty state
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Spacing.sp48,
    paddingHorizontal: Spacing.sp24,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Spacing.sp12,
  },
  emptyIconRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sp4,
  },
  emptyTitle: {
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  emptyDesc: {
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 380,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
    height: 44,
    paddingHorizontal: Spacing.sp20,
    borderRadius: Radius.md,
    marginTop: Spacing.sp8,
  },
  emptyActionText: {
    color: '#070A12',
    fontWeight: '700',
  },

  // No search matches
  noMatchCard: {
    padding: Spacing.sp32,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.sp4,
  },
});
