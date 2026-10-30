import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { HistoryItem } from '@/hooks/use-history';
import {
  MaxContentWidth,
  Radius,
  ScreenPadding,
  Spacing,
} from '@/constants/theme';
import { useHistory } from '@/hooks/use-history';
import { useTheme } from '@/hooks/use-theme';

// ─── Types ───────────────────────────────────────────────────────────────────

type RiskLevel = 'safe' | 'warning' | 'danger';

// ─── Risk Indicator ──────────────────────────────────────────────────────────

function RiskPill({
  color,
  level,
}: {
  color: RiskLevel;
  level: string;
}) {
  const theme = useTheme();
  const surfaceKey = `${color}Surface` as const;
  const bg = (theme as any)[surfaceKey] ?? theme.surface;
  const fg = (theme as any)[color]      ?? theme.accent;

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <ThemedText variant="labelBold" style={{ color: fg }}>
        {level}
      </ThemedText>
    </View>
  );
}

function ScoreDot({ color, score }: { color: RiskLevel; score: number }) {
  const theme = useTheme();
  const fg    = (theme as any)[color] as string;

  return (
    <View style={[styles.scoreDot, { borderColor: fg + '50', backgroundColor: (`${color}Surface` in theme) ? (theme as any)[`${color}Surface`] : theme.surfaceSecondary }]}>
      <ThemedText variant="labelBold" style={{ color: fg }}>
        {score}
      </ThemedText>
    </View>
  );
}

// ─── History Row ─────────────────────────────────────────────────────────────

function HistoryRow({ item, isLast }: { item: HistoryItem; isLast: boolean }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.historyRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      {/* Score indicator */}
      <ScoreDot color={item.color as RiskLevel} score={item.score} />

      {/* Content */}
      <View style={styles.historyRowContent}>
        <View style={styles.historyRowTop}>
          <RiskPill color={item.color as RiskLevel} level={item.level} />
          <ThemedText variant="caption" color="textTertiary">
            {item.date}
          </ThemedText>
        </View>
        <ThemedText
          variant="body"
          color="textSecondary"
          numberOfLines={2}
          style={styles.historyRowText}
        >
          {item.text}
        </ThemedText>
      </View>
    </View>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState() {
  const theme = useTheme();

  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {/* Simple clock/history icon using text */}
        <ThemedText
          variant="subheading"
          color="textTertiary"
          style={{ lineHeight: 28 }}
        >
          ⊙
        </ThemedText>
      </View>
      <ThemedText variant="bodyMedium" color="text" style={styles.emptyTitle}>
        No scans yet
      </ThemedText>
      <ThemedText
        variant="label"
        color="textSecondary"
        style={styles.emptyDesc}
      >
        Analyze a message on the Analyzer tab and it will appear here.
      </ThemedText>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function HistoryScreen() {
  const theme = useTheme();
  const { history, isLoading, clearHistory } = useHistory();

  return (
    <ThemedView style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >

          {/* ─ Header ─────────────────────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <ThemedText variant="title" color="text">
                History
              </ThemedText>
              {history.length > 0 && (
                <Pressable
                  onPress={clearHistory}
                  style={styles.clearAllBtn}
                  accessibilityLabel="Clear all history"
                  accessibilityRole="button"
                >
                  <ThemedText variant="label" color="textSecondary">
                    Clear all
                  </ThemedText>
                </Pressable>
              )}
            </View>
            <ThemedText variant="body" color="textSecondary" style={styles.headerSub}>
              {history.length > 0
                ? `${history.length} previous ${history.length === 1 ? 'scan' : 'scans'}`
                : 'Your recent scans will appear here.'}
            </ThemedText>
          </View>

          {/* ─ Body ───────────────────────────────────────────── */}
          {isLoading ? (
            <View style={styles.loadingWrapper}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : history.length === 0 ? (
            <EmptyState />
          ) : (
            <View
              style={[
                styles.listCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {history.map((item, i) => (
                <HistoryRow
                  key={item.id}
                  item={item}
                  isLast={i === history.length - 1}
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
    maxWidth:       MaxContentWidth,
    width:          '100%',
    alignSelf:      'center',
    paddingHorizontal: ScreenPadding,
    paddingTop:     Spacing.sp24,
    paddingBottom:  Spacing.sp64 + Spacing.sp40,
    gap:            Spacing.sp16,
  },

  // Header
  header: {
    gap:          Spacing.sp6,
    marginBottom: Spacing.sp8,
  },
  headerRow: {
    flexDirection:  'row',
    alignItems:     'center',
    justifyContent: 'space-between',
  },
  headerSub: {
    lineHeight: 22,
  },
  clearAllBtn: {
    paddingVertical:   Spacing.sp6,
    paddingHorizontal: Spacing.sp8,
  },

  // List
  listCard: {
    borderRadius: Radius.lg,
    borderWidth:  1,
    overflow:     'hidden',
  },

  // Row
  historyRow: {
    flexDirection:  'row',
    alignItems:     'flex-start',
    gap:            Spacing.sp14,
    padding:        Spacing.sp16,
  },
  scoreDot: {
    width:          44,
    height:         44,
    borderRadius:   22,
    borderWidth:    1.5,
    alignItems:     'center',
    justifyContent: 'center',
    flexShrink:     0,
  },
  historyRowContent: {
    flex: 1,
    gap:  Spacing.sp6,
  },
  historyRowTop: {
    flexDirection:  'row',
    alignItems:     'center',
    justifyContent: 'space-between',
    gap:            Spacing.sp8,
  },
  pill: {
    paddingHorizontal: Spacing.sp8,
    paddingVertical:   Spacing.sp2,
    borderRadius:      Radius.sm,
  },
  historyRowText: {
    lineHeight: 21,
  },

  // Loading
  loadingWrapper: {
    paddingVertical: Spacing.sp48,
    alignItems:      'center',
  },

  // Empty state
  emptyState: {
    alignItems:    'center',
    paddingTop:    Spacing.sp40,
    paddingBottom: Spacing.sp32,
    gap:           Spacing.sp12,
  },
  emptyIcon: {
    width:          56,
    height:         56,
    borderRadius:   28,
    borderWidth:    1,
    alignItems:     'center',
    justifyContent: 'center',
    marginBottom:   Spacing.sp4,
  },
  emptyTitle: {
    textAlign: 'center',
  },
  emptyDesc: {
    textAlign:  'center',
    lineHeight: 20,
    maxWidth:   260,
  },
});
