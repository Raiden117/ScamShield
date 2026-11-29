import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from '@/components/icons';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, Radius, ScreenPadding, Spacing } from '@/constants/theme';
import { HistoryItem, useHistory } from '@/hooks/use-history';
import { useTheme } from '@/hooks/use-theme';

// ─── Types & Constants ───────────────────────────────────────────────────────

type RiskLevel = 'safe' | 'warning' | 'danger';
type FilterType = 'all' | 'danger' | 'warning' | 'safe';

type RecordedInsight = {
  title?: string;
  desc?: string;
  type?: string;
};

const CONTENT_MAX_WIDTH = 1080;

const FILTER_OPTIONS: readonly { id: FilterType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'danger', label: 'High Risk' },
  { id: 'warning', label: 'Moderate' },
  { id: 'safe', label: 'Safe' },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function normalizeRiskLevel(color: string | undefined): RiskLevel {
  if (color === 'danger' || color === 'warning' || color === 'safe') {
    return color;
  }
  return 'safe';
}

function getRiskPalette(theme: ReturnType<typeof useTheme>, level: RiskLevel) {
  switch (level) {
    case 'danger':
      return { fg: theme.danger, bg: theme.dangerSurface, text: theme.dangerText };
    case 'warning':
      return { fg: theme.warning, bg: theme.warningSurface, text: theme.warningText };
    case 'safe':
    default:
      return { fg: theme.safe, bg: theme.safeSurface, text: theme.safeText };
  }
}

function getRiskIcon(level: RiskLevel) {
  switch (level) {
    case 'danger':
      return ShieldAlert;
    case 'warning':
      return AlertTriangle;
    case 'safe':
    default:
      return ShieldCheck;
  }
}

function getInsightIcon(level: RiskLevel) {
  switch (level) {
    case 'danger':
      return AlertCircle;
    case 'warning':
      return AlertTriangle;
    case 'safe':
    default:
      return CheckCircle2;
  }
}

// ─── Stat Card ───────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  dotColor,
  valueColor,
  isNarrow,
}: {
  label: string;
  value: number;
  dotColor?: string;
  valueColor?: string;
  isNarrow: boolean;
}) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.statCard,
        isNarrow ? styles.statCardNarrow : styles.statCardWide,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.statLabelRow}>
        {dotColor ? (
          <View style={[styles.statDot, { backgroundColor: dotColor }]} />
        ) : null}
        <ThemedText
          variant="label"
          color="textSecondary"
          numberOfLines={1}
          style={styles.statLabelText}
        >
          {label}
        </ThemedText>
      </View>
      <ThemedText
        variant="title"
        style={[
          styles.statValue,
          { color: valueColor ?? theme.text },
        ]}
      >
        {value}
      </ThemedText>
    </View>
  );
}

// ─── Threat Distribution Bar ─────────────────────────────────────────────────

function ThreatDistributionCard({
  threats,
  warnings,
  safe,
  total,
}: {
  threats: number;
  warnings: number;
  safe: number;
  total: number;
}) {
  const theme = useTheme();
  const detectionRate = total > 0 ? Math.round((threats / total) * 100) : 0;

  return (
    <View
      style={[
        styles.distributionCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.distributionHeader}>
        <ThemedText variant="labelBold" color="text">
          Threat Distribution
        </ThemedText>
        <ThemedText variant="code" color="textSecondary" style={styles.monoTabular}>
          {detectionRate}% high-risk
        </ThemedText>
      </View>

      <View
        style={[
          styles.distributionTrack,
          { backgroundColor: theme.surfaceSecondary },
        ]}
        accessibilityLabel={`Threat distribution: ${threats} high risk, ${warnings} moderate risk, ${safe} safe`}
      >
        {threats > 0 && (
          <View
            style={[
              styles.distributionSegment,
              { flex: threats, backgroundColor: theme.danger },
            ]}
          />
        )}
        {warnings > 0 && (
          <View
            style={[
              styles.distributionSegment,
              { flex: warnings, backgroundColor: theme.warning },
            ]}
          />
        )}
        {safe > 0 && (
          <View
            style={[
              styles.distributionSegment,
              { flex: safe, backgroundColor: theme.safe },
            ]}
          />
        )}
      </View>

      <View style={styles.distributionLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.danger }]} />
          <ThemedText variant="caption" color="textSecondary">
            High Risk
          </ThemedText>
          <ThemedText variant="code" color="text" style={styles.legendCount}>
            {threats}
          </ThemedText>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.warning }]} />
          <ThemedText variant="caption" color="textSecondary">
            Moderate
          </ThemedText>
          <ThemedText variant="code" color="text" style={styles.legendCount}>
            {warnings}
          </ThemedText>
        </View>

        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: theme.safe }]} />
          <ThemedText variant="caption" color="textSecondary">
            Safe
          </ThemedText>
          <ThemedText variant="code" color="text" style={styles.legendCount}>
            {safe}
          </ThemedText>
        </View>
      </View>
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
  const [expanded, setExpanded] = useState(false);

  const riskLevel = normalizeRiskLevel(item.color);
  const palette = getRiskPalette(theme, riskLevel);
  const RiskIcon = getRiskIcon(riskLevel);

  const insights = Array.isArray(item.insights) ? item.insights : [];
  const findingsCount = insights.length;
  const hasInsights = findingsCount > 0;

  const toggleExpanded = () => {
    if (hasInsights) {
      setExpanded((prev) => !prev);
    }
  };

  return (
    <View
      style={[
        styles.historyCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      {/* Left semantic severity stripe */}
      <View style={[styles.severityStripe, { backgroundColor: palette.fg }]} />

      <View style={styles.historyCardInner}>
        {/* Top Metadata Row — delete Pressable kept as a sibling to avoid nested Pressables */}
        <View style={styles.cardHeaderRow}>
          <Pressable
            onPress={toggleExpanded}
            disabled={!hasInsights}
            style={styles.cardHeaderMainPressable}
            accessibilityRole={hasInsights ? 'button' : undefined}
            accessibilityState={hasInsights ? { expanded } : undefined}
          >
            <View style={styles.cardHeaderLeft}>
              <View
                style={[
                  styles.scoreBox,
                  { backgroundColor: palette.bg, borderColor: theme.border },
                ]}
              >
                <ThemedText
                  variant="code"
                  style={[styles.scoreValue, { color: palette.fg }]}
                >
                  {item.score}/100
                </ThemedText>
              </View>

              <View style={styles.levelBadge}>
                <RiskIcon size={13} color={palette.fg} strokeWidth={2.2} />
                <ThemedText
                  variant="labelBold"
                  style={{ color: palette.fg }}
                  numberOfLines={1}
                >
                  {item.level}
                </ThemedText>
              </View>
            </View>

            <View style={styles.dateGroup}>
              <Clock size={11} color={theme.textTertiary} strokeWidth={2} />
              <ThemedText
                variant="code"
                color="textTertiary"
                style={styles.dateText}
                numberOfLines={1}
              >
                {item.date}
              </ThemedText>
            </View>
          </Pressable>

          <Pressable
            onPress={onDelete}
            hitSlop={6}
            style={({ pressed }) => [
              styles.deleteBtn,
              { borderColor: theme.borderSubtle },
              pressed && { opacity: 0.65, backgroundColor: theme.surfaceSecondary },
            ]}
            accessibilityLabel="Delete entry"
            accessibilityRole="button"
          >
            <Trash2 size={14} color={theme.textTertiary} strokeWidth={1.8} />
          </Pressable>
        </View>

        {/* Body & Footer */}
        <Pressable
          onPress={toggleExpanded}
          disabled={!hasInsights}
          style={({ pressed }) => [
            styles.cardBodyPressable,
            hasInsights && pressed && { opacity: 0.88 },
          ]}
        >
          <View
            style={[
              styles.payloadContainer,
              {
                backgroundColor: theme.surfaceSecondary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <ThemedText
              variant="body"
              color="textSecondary"
              numberOfLines={expanded ? undefined : 2}
              style={styles.payloadText}
            >
              {item.text}
            </ThemedText>
          </View>

          <View style={styles.cardFooter}>
            <View style={styles.findingsMeta}>
              <FileText size={12} color={theme.textTertiary} strokeWidth={2} />
              <ThemedText variant="caption" color="textTertiary">
                {findingsCount}{' '}
                {findingsCount === 1 ? 'finding' : 'findings'} recorded
              </ThemedText>
            </View>

            {hasInsights && (
              <View style={styles.detailsToggle}>
                <ThemedText variant="caption" color="accentText" style={styles.detailsLabel}>
                  {expanded ? 'Hide details' : 'Details'}
                </ThemedText>
                {expanded ? (
                  <ChevronUp size={13} color={theme.accentText} strokeWidth={2.2} />
                ) : (
                  <ChevronDown size={13} color={theme.accentText} strokeWidth={2.2} />
                )}
              </View>
            )}
          </View>
        </Pressable>

        {/* Expandable Recorded Findings */}
        {expanded && hasInsights && (
          <View
            style={[
              styles.insightsPanel,
              { borderTopColor: theme.border },
            ]}
          >
            <ThemedText
              variant="caption"
              color="textTertiary"
              style={styles.insightsSectionLabel}
            >
              RECORDED FINDINGS
            </ThemedText>

            <View style={styles.insightsList}>
              {insights.map((rawInsight, idx) => {
                if (typeof rawInsight === 'string') {
                  return (
                    <View
                      key={idx}
                      style={[
                        styles.insightRow,
                        idx < insights.length - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: theme.borderSubtle,
                        },
                      ]}
                    >
                      <CheckCircle2
                        size={14}
                        color={theme.textSecondary}
                        strokeWidth={2}
                      />
                      <ThemedText
                        variant="label"
                        color="textSecondary"
                        style={styles.insightDesc}
                      >
                        {rawInsight}
                      </ThemedText>
                    </View>
                  );
                }

                const insight = (rawInsight ?? {}) as RecordedInsight;
                const insightLevel = normalizeRiskLevel(insight.type);
                const insightPalette = getRiskPalette(theme, insightLevel);
                const InsightIcon = getInsightIcon(insightLevel);

                return (
                  <View
                    key={idx}
                    style={[
                      styles.insightRow,
                      idx < insights.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.insightIconWrap}>
                      <InsightIcon
                        size={14}
                        color={insightPalette.fg}
                        strokeWidth={2.2}
                      />
                    </View>
                    <View style={styles.insightTextWrap}>
                      {insight.title ? (
                        <ThemedText variant="labelBold" color="text">
                          {insight.title}
                        </ThemedText>
                      ) : null}
                      {insight.desc ? (
                        <ThemedText
                          variant="label"
                          color="textSecondary"
                          style={styles.insightDesc}
                        >
                          {insight.desc}
                        </ThemedText>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState() {
  const theme = useTheme();
  const router = useRouter();

  return (
    <View
      style={[
        styles.emptyCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View
        style={[
          styles.emptyIconRing,
          { backgroundColor: theme.surfaceSecondary, borderColor: theme.border },
        ]}
      >
        <Shield size={22} color={theme.accent} strokeWidth={1.8} />
      </View>
      <ThemedText variant="heading" color="text" style={styles.emptyTitle}>
        No Scan History Yet
      </ThemedText>
      <ThemedText variant="body" color="textSecondary" style={styles.emptyDesc}>
        Analyzed messages, suspicious links, and extracted screenshots will appear here with risk scores and recorded findings.
      </ThemedText>
      <Pressable
        onPress={() => router.push('/')}
        style={({ pressed }) => [
          styles.emptyActionBtn,
          { backgroundColor: theme.accent },
          pressed && { opacity: 0.85 },
        ]}
        accessibilityRole="button"
      >
        <ThemedText
          variant="bodySemibold"
          style={[styles.emptyActionText, { color: theme.textInverse }]}
        >
          Analyze a Message
        </ThemedText>
        <ArrowRight size={15} color={theme.textInverse} strokeWidth={2.3} />
      </Pressable>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { history, isLoading, clearHistory, removeHistoryItem } = useHistory();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchFocused, setSearchFocused] = useState(false);

  const contentWidth = Platform.OS === 'web' && width >= 768 ? width - 236 : width;
  const isNarrow = contentWidth < 580;
  const isWideToolbar = contentWidth >= 680;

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
          contentContainerStyle={[
            styles.scroll,
            isNarrow && styles.scrollNarrow,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ─ Header & Audit Title ─────────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <View style={styles.headerTitleGroup}>
                <ThemedText variant="title" color="text" style={styles.headerTitle}>
                  Overview &amp; Scan History
                </ThemedText>
                <ThemedText variant="body" color="textSecondary" style={styles.headerSub}>
                  Local audit log of analyzed messages, risk scores, and threat classifications.
                </ThemedText>
              </View>

              {history.length > 0 && (
                <Pressable
                  onPress={clearHistory}
                  style={({ pressed }) => [
                    styles.clearAllBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                    pressed && {
                      opacity: 0.75,
                      backgroundColor: theme.surfaceSecondary,
                    },
                  ]}
                  accessibilityLabel="Clear history"
                  accessibilityRole="button"
                >
                  <Trash2 size={13} color={theme.danger} strokeWidth={2} />
                  <ThemedText
                    variant="label"
                    style={{ color: theme.danger, fontWeight: '600' }}
                  >
                    Clear History
                  </ThemedText>
                </Pressable>
              )}
            </View>
          </View>

          {/* ─ Statistics Grid & Threat Distribution (if items exist) ─ */}
          {history.length > 0 && (
            <View style={styles.overviewSection}>
              <View
                style={[
                  styles.statsGrid,
                  isNarrow ? styles.statsGridNarrow : styles.statsGridWide,
                ]}
              >
                <StatCard
                  label="Total Analyzed"
                  value={stats.total}
                  dotColor={theme.accent}
                  isNarrow={isNarrow}
                />
                <StatCard
                  label="High Risk"
                  value={stats.threats}
                  dotColor={theme.danger}
                  valueColor={theme.danger}
                  isNarrow={isNarrow}
                />
                <StatCard
                  label="Moderate Risk"
                  value={stats.warnings}
                  dotColor={theme.warning}
                  valueColor={theme.warning}
                  isNarrow={isNarrow}
                />
                <StatCard
                  label="Safe"
                  value={stats.safe}
                  dotColor={theme.safe}
                  valueColor={theme.safe}
                  isNarrow={isNarrow}
                />
              </View>

              <ThreatDistributionCard
                threats={stats.threats}
                warnings={stats.warnings}
                safe={stats.safe}
                total={stats.total}
              />
            </View>
          )}

          {/* ─ Search & Segmented Filter Toolbar ───────────────── */}
          {history.length > 0 && (
            <View
              style={[
                styles.toolbar,
                isWideToolbar ? styles.toolbarRow : styles.toolbarCol,
              ]}
            >
              {/* Search Box */}
              <View
                style={[
                  styles.searchBox,
                  isWideToolbar && styles.searchBoxFlex,
                  {
                    backgroundColor: theme.surface,
                    borderColor: searchFocused ? theme.accent : theme.border,
                  },
                ]}
              >
                <Search size={14} color={theme.textTertiary} strokeWidth={2} />
                <TextInput
                  style={[
                    styles.searchInput,
                    { color: theme.text },
                    Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : undefined,
                  ]}
                  placeholder="Search messages, URLs, or risk levels..."
                  placeholderTextColor={theme.textTertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  returnKeyType="search"
                />
                {searchQuery.length > 0 && (
                  <Pressable
                    onPress={() => setSearchQuery('')}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.searchClear,
                      { backgroundColor: theme.surfaceSecondary },
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityLabel="Clear search"
                    accessibilityRole="button"
                  >
                    <X size={12} color={theme.textSecondary} strokeWidth={2.2} />
                  </Pressable>
                )}
              </View>

              {/* Segmented Filter Control */}
              <View
                style={[
                  styles.segmentedContainer,
                  !isWideToolbar && styles.segmentedFullWidth,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
                accessibilityRole="tablist"
              >
                {FILTER_OPTIONS.map((option) => {
                  const isActive = activeFilter === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => setActiveFilter(option.id)}
                      style={({ pressed }) => [
                        styles.segmentedItem,
                        !isWideToolbar && styles.segmentedItemFlex,
                        isActive && {
                          backgroundColor: theme.surfaceSecondary,
                        },
                        !isActive && pressed && { opacity: 0.75 },
                      ]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isActive }}
                    >
                      <ThemedText
                        variant="label"
                        numberOfLines={1}
                        style={{
                          color: isActive ? theme.text : theme.textSecondary,
                          fontWeight: isActive ? '600' : '500',
                          fontSize: isNarrow ? 12 : 13,
                        }}
                      >
                        {option.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {/* ─ Body Content ────────────────────────────────────── */}
          {isLoading ? (
            <View style={styles.loadingWrapper}>
              <ActivityIndicator color={theme.accent} size="large" />
              <ThemedText variant="label" color="textSecondary" style={styles.loadingText}>
                Loading scan history…
              </ThemedText>
            </View>
          ) : history.length === 0 ? (
            <EmptyState />
          ) : filteredHistory.length === 0 ? (
            <View
              style={[
                styles.noMatchCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.noMatchIconWrap,
                  {
                    backgroundColor: theme.surfaceSecondary,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Search size={18} color={theme.textSecondary} strokeWidth={1.8} />
              </View>
              <ThemedText variant="bodySemibold" color="text">
                No matching scan records
              </ThemedText>
              <ThemedText
                variant="label"
                color="textSecondary"
                style={styles.noMatchDesc}
              >
                Try refining your search query or switching the risk filter.
              </ThemedText>
              {(searchQuery.length > 0 || activeFilter !== 'all') && (
                <Pressable
                  onPress={() => {
                    setSearchQuery('');
                    setActiveFilter('all');
                  }}
                  style={({ pressed }) => [
                    styles.resetFiltersBtn,
                    {
                      backgroundColor: theme.surfaceSecondary,
                      borderColor: theme.border,
                    },
                    pressed && { opacity: 0.75 },
                  ]}
                  accessibilityRole="button"
                >
                  <ThemedText variant="label" color="text">
                    Reset Filters
                  </ThemedText>
                </Pressable>
              )}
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
    maxWidth: CONTENT_MAX_WIDTH,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: ScreenPadding,
    paddingTop: Spacing.sp24,
    paddingBottom: Spacing.sp64 + Spacing.sp40,
    gap: Spacing.sp16,
  },
  scrollNarrow: {
    paddingHorizontal: Spacing.sp16,
    paddingTop: Spacing.sp16,
  },

  // Header
  header: {
    marginBottom: Spacing.sp4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sp12,
  },
  headerTitleGroup: {
    flex: 1,
    minWidth: 240,
    gap: Spacing.sp4,
  },
  headerTitle: {
    letterSpacing: -0.4,
    fontWeight: '600',
  },
  headerSub: {
    lineHeight: 21,
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingVertical: Spacing.sp8,
    paddingHorizontal: Spacing.sp12,
    borderRadius: Radius.md,
    borderWidth: 1,
    flexShrink: 0,
  },

  // Overview Section (Stats + Distribution)
  overviewSection: {
    gap: Spacing.sp12,
  },
  statsGrid: {
    flexDirection: 'row',
  },
  statsGridWide: {
    flexWrap: 'nowrap',
    gap: Spacing.sp12,
  },
  statsGridNarrow: {
    flexWrap: 'wrap',
    gap: Spacing.sp10,
  },
  statCard: {
    padding: Spacing.sp14,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.sp6,
    minWidth: 0,
  },
  statCardWide: {
    flex: 1,
  },
  statCardNarrow: {
    flexBasis: '46%',
    flexGrow: 1,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    minWidth: 0,
  },
  statDot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  statLabelText: {
    flexShrink: 1,
  },
  statValue: {
    fontFamily: Fonts?.mono,
    fontSize: 24,
    fontWeight: '600',
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },

  // Threat Distribution
  distributionCard: {
    padding: Spacing.sp14,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.sp10,
  },
  distributionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sp8,
  },
  monoTabular: {
    fontVariant: ['tabular-nums'],
  },
  distributionTrack: {
    height: 6,
    borderRadius: Radius.full,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  distributionSegment: {
    height: '100%',
  },
  distributionLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sp16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  legendCount: {
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },

  // Toolbar
  toolbar: {
    gap: 12,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  toolbarCol: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sp12,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Spacing.sp8,
    minWidth: 0,
  },
  searchBoxFlex: {
    flex: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    paddingVertical: 0,
  },
  searchClear: {
    width: 20,
    height: 20,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 2,
    flexShrink: 0,
  },
  segmentedFullWidth: {
    width: '100%',
  },
  segmentedItem: {
    paddingHorizontal: Spacing.sp12,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedItemFlex: {
    flex: 1,
    paddingHorizontal: Spacing.sp6,
  },

  // Audit Log List
  listContainer: {
    gap: Spacing.sp10,
  },
  historyCard: {
    position: 'relative',
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  severityStripe: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  historyCardInner: {
    paddingLeft: Spacing.sp16 + 2,
    paddingRight: Spacing.sp14,
    paddingVertical: Spacing.sp14,
    gap: Spacing.sp10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sp8,
  },
  cardHeaderMainPressable: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sp8,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
    flexShrink: 1,
    minWidth: 0,
  },
  scoreBox: {
    paddingHorizontal: Spacing.sp8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  scoreValue: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  levelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
    flexShrink: 1,
    minWidth: 0,
  },
  dateGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp4,
    flexShrink: 0,
  },
  dateText: {
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  deleteBtn: {
    padding: Spacing.sp6,
    borderRadius: Radius.sm,
    borderWidth: 1,
    flexShrink: 0,
  },
  cardBodyPressable: {
    gap: Spacing.sp10,
  },
  payloadContainer: {
    paddingHorizontal: Spacing.sp12,
    paddingVertical: Spacing.sp10,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  payloadText: {
    fontSize: 13,
    lineHeight: 19,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sp8,
  },
  findingsMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
  },
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  detailsLabel: {
    fontWeight: '600',
  },

  // Expanded Insights
  insightsPanel: {
    marginTop: Spacing.sp4,
    paddingTop: Spacing.sp12,
    borderTopWidth: 1,
    gap: Spacing.sp8,
  },
  insightsSectionLabel: {
    letterSpacing: 0.7,
    fontWeight: '600',
    fontSize: 10,
  },
  insightsList: {
    gap: 0,
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sp10,
    paddingVertical: Spacing.sp8,
  },
  insightIconWrap: {
    paddingTop: 2,
    flexShrink: 0,
  },
  insightTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  insightDesc: {
    lineHeight: 18,
  },

  // Loading
  loadingWrapper: {
    paddingVertical: Spacing.sp64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: Spacing.sp12,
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
    width: 48,
    height: 48,
    borderRadius: Radius.md,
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
    lineHeight: 21,
    maxWidth: 400,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
    height: 40,
    paddingHorizontal: Spacing.sp16,
    borderRadius: Radius.md,
    marginTop: Spacing.sp6,
  },
  emptyActionText: {
    fontWeight: '600',
  },

  // No search matches
  noMatchCard: {
    padding: Spacing.sp32,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  noMatchIconWrap: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sp4,
  },
  noMatchDesc: {
    textAlign: 'center',
  },
  resetFiltersBtn: {
    marginTop: Spacing.sp6,
    paddingHorizontal: Spacing.sp12,
    paddingVertical: Spacing.sp6,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
});
