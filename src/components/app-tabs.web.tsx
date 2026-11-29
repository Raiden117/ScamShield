/**
 * ScamShield AI — Web Application Shell
 * Linear / Vercel / Raycast-inspired responsive navigation shell built on expo-router/ui.
 */
import type { ComponentType } from 'react';
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  type TabTriggerSlotProps,
  type TabListProps,
} from 'expo-router/ui';
import {
  Platform,
  Pressable,
  type PressableStateCallbackType,
  StyleSheet,
  View,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';

import { History, type IconProps, Shield, ShieldCheck } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const DESKTOP_BREAKPOINT = 768;

const PIPELINE_MODULES = [
  'Llama 3.1-8B',
  'Vision OCR',
  'OpenPhish + PhishTank',
] as const;

type WebPressableState = PressableStateCallbackType & {
  hovered?: boolean;
  focused?: boolean;
};

const webTransitionStyle: ViewStyle | undefined =
  Platform.OS === 'web'
    ? ({
        transitionProperty: 'background-color, border-color, opacity',
        transitionDuration: '150ms',
        transitionTimingFunction: 'ease',
      } as unknown as ViewStyle)
    : undefined;

export default function AppTabs() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= DESKTOP_BREAKPOINT;
  const scheme = useColorScheme() ?? 'dark';
  const colors = Colors[scheme === 'light' ? 'light' : 'dark'];

  return (
    <Tabs
      style={{
        flex: 1,
        flexDirection: isDesktop ? 'row' : 'column',
        backgroundColor: colors.background,
      }}
    >
      <TabList asChild>
        <ShellNavigation isDesktop={isDesktop}>
          <TabTrigger name="home" href="/" asChild>
            <NavItem icon={ShieldCheck} isDesktop={isDesktop}>
              Scan Message
            </NavItem>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <NavItem icon={History} isDesktop={isDesktop}>
              Overview & History
            </NavItem>
          </TabTrigger>
        </ShellNavigation>
      </TabList>
      <TabSlot style={{ flex: 1, minWidth: 0 }} />
    </Tabs>
  );
}

// ─── Shell Navigation (Sidebar on Desktop, Compact Top Bar on Mobile) ────────

function ShellNavigation({
  isDesktop,
  style,
  children,
  ...props
}: TabListProps & { isDesktop: boolean }) {
  const scheme = useColorScheme() ?? 'dark';
  const colors = Colors[scheme === 'light' ? 'light' : 'dark'];

  if (isDesktop) {
    return (
      <View
        {...props}
        style={[
          style,
          styles.sidebar,
          {
            backgroundColor: colors.surface,
            borderRightColor: colors.border,
          },
        ]}
      >
        {/* Top: Brand Header & Primary Workspace Links */}
        <View style={styles.sidebarTop}>
          <View style={styles.brandHeader}>
            <View
              style={[
                styles.brandIconBox,
                {
                  backgroundColor: colors.surfaceSecondary,
                  borderColor: colors.border,
                },
              ]}
            >
              <Shield size={15} color={colors.accent} strokeWidth={2} />
            </View>
            <View style={styles.brandTitleRow}>
              <ThemedText variant="bodySemibold" color="text" style={styles.brandTitle}>
                ScamShield
              </ThemedText>
              <ThemedText variant="code" color="textTertiary" style={styles.versionLabel}>
                v1.0
              </ThemedText>
            </View>
          </View>

          <View style={styles.navSection}>
            <ThemedText variant="caption" color="textTertiary" style={styles.sectionLabel}>
              WORKSPACE
            </ThemedText>
            <View style={styles.sidebarNavList}>{children}</View>
          </View>
        </View>

        {/* Footer: Configured Detection Pipeline */}
        <View style={[styles.sidebarFooter, { borderTopColor: colors.border }]}>
          <ThemedText variant="caption" color="textTertiary" style={styles.sectionLabel}>
            DETECTION PIPELINE
          </ThemedText>
          <View style={styles.pipelineList}>
            {PIPELINE_MODULES.map((moduleName) => (
              <View key={moduleName} style={styles.pipelineRow}>
                <View style={[styles.statusDot, { backgroundColor: colors.safe }]} />
                <ThemedText
                  variant="caption"
                  color="textSecondary"
                  numberOfLines={1}
                  style={styles.pipelineLabel}
                >
                  {moduleName}
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View
      {...props}
      style={[
        style,
        styles.mobileNavWrapper,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <View style={[styles.mobileBrandHeader, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.brandTitleRow}>
          <View
            style={[
              styles.mobileBrandIconBox,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <Shield size={13} color={colors.accent} strokeWidth={2} />
          </View>
          <ThemedText variant="bodySemibold" color="text" style={styles.brandTitle}>
            ScamShield
          </ThemedText>
          <ThemedText variant="code" color="textTertiary" style={styles.versionLabel}>
            v1.0
          </ThemedText>
        </View>

        <View style={styles.mobileStatusRow}>
          <View style={[styles.statusDot, { backgroundColor: colors.safe }]} />
          <ThemedText variant="caption" color="textSecondary">
            Online
          </ThemedText>
        </View>
      </View>

      <View style={styles.mobileTabBar}>{children}</View>
    </View>
  );
}

// ─── Nav Item ────────────────────────────────────────────────────────────────

function NavItem({
  children,
  isFocused,
  icon: Icon,
  isDesktop,
  ...props
}: TabTriggerSlotProps & {
  icon?: ComponentType<IconProps>;
  isDesktop: boolean;
}) {
  const scheme = useColorScheme() ?? 'dark';
  const colors = Colors[scheme === 'light' ? 'light' : 'dark'];

  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: Boolean(isFocused) }}
      style={(state) => {
        const { pressed, hovered, focused } = state as WebPressableState;
        const backgroundColor = isFocused
          ? colors.surfaceSecondary
          : hovered
            ? colors.borderSubtle
            : 'transparent';

        return [
          isDesktop ? styles.sidebarNavItem : styles.mobileNavItem,
          webTransitionStyle,
          {
            backgroundColor,
            borderColor: focused
              ? colors.accent
              : !isDesktop && isFocused
                ? colors.border
                : 'transparent',
          },
          pressed && styles.pressedItem,
        ];
      }}
    >
      {(state) => {
        const { hovered } = state as WebPressableState;
        const activeOrHovered = Boolean(isFocused || hovered);
        const iconColor = isFocused
          ? colors.accent
          : hovered
            ? colors.text
            : colors.textSecondary;
        const textColor = activeOrHovered ? colors.text : colors.textSecondary;

        return (
          <>
            {isDesktop && isFocused && (
              <View style={[styles.activeAccentBar, { backgroundColor: colors.accent }]} />
            )}
            {Icon && (
              <Icon
                size={15}
                color={iconColor}
                strokeWidth={isFocused ? 2.1 : 1.75}
              />
            )}
            <ThemedText
              variant={isFocused ? 'labelBold' : 'label'}
              numberOfLines={1}
              style={{ color: textColor }}
            >
              {children}
            </ThemedText>
          </>
        );
      }}
    </Pressable>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  sidebar: {
    width: 236,
    flexShrink: 0,
    flexDirection: 'column',
    justifyContent: 'space-between',
    borderRightWidth: 1,
    paddingTop: Spacing.sp16,
    paddingBottom: Spacing.sp16,
    paddingHorizontal: Spacing.sp12,
  },
  sidebarTop: {
    gap: Spacing.sp20,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
    paddingHorizontal: Spacing.sp8,
  },
  brandIconBox: {
    width: 28,
    height: 28,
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
  brandTitle: {
    letterSpacing: -0.25,
  },
  versionLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  navSection: {
    gap: Spacing.sp6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.6,
    paddingHorizontal: Spacing.sp8,
  },
  sidebarNavList: {
    flexDirection: 'column',
    gap: Spacing.sp4,
  },
  sidebarNavItem: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp10,
    minHeight: 38,
    paddingVertical: Spacing.sp8,
    paddingHorizontal: Spacing.sp10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  activeAccentBar: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 2,
    borderRadius: 1,
  },
  sidebarFooter: {
    borderTopWidth: 1,
    paddingTop: Spacing.sp14,
    gap: Spacing.sp8,
  },
  pipelineList: {
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp8,
  },
  pipelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp8,
  },
  pipelineLabel: {
    fontSize: 12,
    lineHeight: 16,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  mobileNavWrapper: {
    width: '100%',
    flexDirection: 'column',
    justifyContent: 'flex-start',
    borderBottomWidth: 1,
    zIndex: 100,
  },
  mobileBrandHeader: {
    height: 48,
    paddingHorizontal: Spacing.sp16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mobileBrandIconBox: {
    width: 24,
    height: 24,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sp6,
    flexShrink: 0,
  },
  mobileTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sp12,
    paddingVertical: Spacing.sp6,
    gap: Spacing.sp8,
  },
  mobileNavItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sp6,
    paddingHorizontal: Spacing.sp10,
    paddingVertical: Spacing.sp8,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  pressedItem: {
    opacity: 0.82,
  },
});
