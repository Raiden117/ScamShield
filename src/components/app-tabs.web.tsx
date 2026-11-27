/**
 * World-class precision navigation bar for ScamShield AI.
 * Linear / Raycast inspired: deliberate typography, status telemetry, crisp iconography.
 */
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, View, StyleSheet } from 'react-native';
import { Shield, ShieldCheck, History, Radio } from '@/components/icons';

import { ThemedText } from './themed-text';
import { Colors, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function AppTabs() {
  return (
    <Tabs>
      <TabList asChild>
        <NavBar>
          <TabTrigger name="home" href="/" asChild>
            <NavItem icon={ShieldCheck}>Analyzer</NavItem>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <NavItem icon={History}>Scan History</NavItem>
          </TabTrigger>
        </NavBar>
      </TabList>
      <TabSlot style={{ flex: 1 }} />
    </Tabs>
  );
}

// ─── Nav bar ─────────────────────────────────────────────────────────────────

function NavBar(props: TabListProps) {
  const scheme = useColorScheme() ?? 'dark';
  const colors = Colors[scheme === 'light' ? 'light' : 'dark'];

  return (
    <View
      {...props}
      style={[
        styles.navBarOuter,
        { backgroundColor: colors.background, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.navBarInner}>
        {/* Left: Brand mark */}
        <View style={styles.brandGroup}>
          <View style={[styles.brandIconWrapper, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
            <Shield size={16} color={colors.accent} strokeWidth={2.2} />
          </View>
          <View style={styles.brandTitleRow}>
            <ThemedText variant="bodySemibold" color="text" style={styles.brandText}>
              ScamShield
            </ThemedText>
            <View style={[styles.versionPill, { backgroundColor: colors.accentSurface, borderColor: colors.accent + '33' }]}>
              <ThemedText variant="caption" style={{ color: colors.accent, fontWeight: '600', fontSize: 10 }}>
                AI GUARD
              </ThemedText>
            </View>
          </View>
        </View>

        {/* Center: Tab triggers */}
        <View style={[styles.tabRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {props.children}
        </View>

        {/* Right: Telemetry / Status indicator */}
        <View style={styles.statusContainer}>
          <View style={[styles.statusDot, { backgroundColor: colors.accent }]} />
          <ThemedText variant="caption" color="textSecondary" style={styles.statusText}>
            Threat Engine Online
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

// ─── Nav item ─────────────────────────────────────────────────────────────────

function NavItem({
  children,
  isFocused,
  icon: Icon,
  ...props
}: TabTriggerSlotProps & { icon?: any }) {
  const scheme = useColorScheme() ?? 'dark';
  const colors = Colors[scheme === 'light' ? 'light' : 'dark'];

  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        styles.navItem,
        isFocused && { backgroundColor: colors.surfaceSecondary },
        pressed && { opacity: 0.8 },
      ]}
      accessibilityRole="tab"
    >
      {Icon && (
        <Icon
          size={14}
          color={isFocused ? colors.accent : colors.textSecondary}
          strokeWidth={isFocused ? 2.2 : 1.8}
        />
      )}
      <ThemedText
        variant={isFocused ? 'labelBold' : 'label'}
        style={{
          color: isFocused ? colors.text : colors.textSecondary,
        }}
      >
        {children}
      </ThemedText>
    </Pressable>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  navBarOuter: {
    width: '100%',
    borderBottomWidth: 1,
    alignItems: 'center',
    zIndex: 100,
  },
  navBarInner: {
    width: '100%',
    maxWidth: MaxContentWidth + Spacing.sp40,
    paddingHorizontal: Spacing.sp20,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
  },
  brandIconWrapper: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  brandText: {
    letterSpacing: -0.4,
    fontWeight: '700',
    fontSize: 16,
  },
  versionPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 2,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp12,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
});

