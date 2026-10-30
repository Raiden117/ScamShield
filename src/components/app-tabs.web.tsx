/**
 * Web-only top navigation bar for ScamShield AI.
 * Clean, horizontal nav — no Docs link, no brand clutter.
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

import { ThemedText } from './themed-text';

import { Colors, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function AppTabs() {
  return (
    <Tabs>
      <TabList asChild>
        <NavBar>
          <TabTrigger name="home" href="/" asChild>
            <NavItem>Analyzer</NavItem>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <NavItem>History</NavItem>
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
  const colors = Colors[scheme === 'unspecified' ? 'dark' : scheme];

  return (
    <View
      {...props}
      style={[
        styles.navBarOuter,
        { backgroundColor: colors.background, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.navBarInner}>
        {/* Brand mark */}
        <ThemedText variant="bodySemibold" color="text" style={styles.brand}>
          ScamShield
        </ThemedText>

        {/* Tab triggers */}
        <View style={styles.tabRow}>
          {props.children}
        </View>
      </View>
    </View>
  );
}

// ─── Nav item ─────────────────────────────────────────────────────────────────

function NavItem({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const scheme = useColorScheme() ?? 'dark';
  const colors = Colors[scheme === 'unspecified' ? 'dark' : scheme];

  return (
    <Pressable
      {...props}
      style={({ pressed }) => [styles.navItem, pressed && { opacity: 0.7 }]}
      accessibilityRole="tab"
    >
      <ThemedText
        variant={isFocused ? 'bodySemibold' : 'body'}
        style={{
          color: isFocused ? colors.accent : colors.textSecondary,
        }}
      >
        {children}
      </ThemedText>
      {/* Active underline indicator */}
      {isFocused && (
        <View
          style={[styles.activeIndicator, { backgroundColor: colors.accent }]}
        />
      )}
    </Pressable>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  navBarOuter: {
    width:           '100%',
    borderBottomWidth: 1,
    alignItems:      'center',
    zIndex:          100,
  },
  navBarInner: {
    width:          '100%',
    maxWidth:       MaxContentWidth + Spacing.sp40,
    paddingHorizontal: Spacing.sp20,
    height:         52,
    flexDirection:  'row',
    alignItems:     'center',
    gap:            Spacing.sp24,
  },
  brand: {
    letterSpacing: -0.3,
    marginRight:   Spacing.sp8,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems:    'center',
    gap:           Spacing.sp4,
  },
  navItem: {
    paddingHorizontal: Spacing.sp12,
    height:            52,
    alignItems:        'center',
    justifyContent:    'center',
    position:          'relative',
  },
  activeIndicator: {
    position: 'absolute',
    bottom:   0,
    left:     Spacing.sp12,
    right:    Spacing.sp12,
    height:   2,
    borderRadius: Radius.full,
  },
});
