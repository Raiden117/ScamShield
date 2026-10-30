import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, Typography, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type TextVariant =
  | 'display'    // 34px semibold — used very sparingly
  | 'title'      // 28px semibold — screen titles
  | 'heading'    // 24px semibold — section headings
  | 'subheading' // 20px medium
  | 'body'       // 15px regular — default
  | 'bodyMedium' // 15px medium
  | 'bodySemibold'// 15px semibold
  | 'label'      // 13px medium — labels, captions
  | 'labelBold'  // 13px semibold
  | 'caption'    // 11px regular — metadata
  | 'code';      // monospace 13px

export type ThemedTextProps = TextProps & {
  variant?: TextVariant;
  color?: ThemeColor;
  /**
   * @deprecated Use `variant` instead. Kept for backwards compat.
   */
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  /**
   * @deprecated Use `color` instead. Kept for backwards compat.
   */
  themeColor?: ThemeColor;
};

export function ThemedText({
  style,
  variant,
  color,
  type,
  themeColor,
  ...rest
}: ThemedTextProps) {
  const theme = useTheme();

  // Resolve color — new prop takes priority, then old prop, then default
  const resolvedColor = color ?? themeColor ?? 'text';

  // Resolve variant — prefer new `variant`, fall back to legacy `type`
  const resolvedVariant: TextVariant = variant ?? legacyTypeToVariant(type);

  return (
    <Text
      style={[
        { color: theme[resolvedColor] },
        variantStyles[resolvedVariant],
        style,
      ]}
      {...rest}
    />
  );
}

function legacyTypeToVariant(type?: string): TextVariant {
  switch (type) {
    case 'title':      return 'title';
    case 'subtitle':   return 'heading';
    case 'small':      return 'label';
    case 'smallBold':  return 'labelBold';
    case 'code':       return 'code';
    case 'link':       return 'label';
    case 'linkPrimary':return 'label';
    default:           return 'body';
  }
}

const variantStyles = StyleSheet.create({
  display: {
    fontSize:   Typography['3xl'],  // 34
    fontWeight: Typography.semibold,
    lineHeight: 34 * Typography.snug,
    letterSpacing: -0.5,
  },
  title: {
    fontSize:   Typography['2xl'],  // 28
    fontWeight: Typography.semibold,
    lineHeight: 28 * Typography.snug,
    letterSpacing: -0.3,
  },
  heading: {
    fontSize:   Typography.xl,      // 24
    fontWeight: Typography.semibold,
    lineHeight: 24 * Typography.snug,
    letterSpacing: -0.2,
  },
  subheading: {
    fontSize:   Typography.lg,      // 20
    fontWeight: Typography.medium,
    lineHeight: 20 * Typography.snug,
    letterSpacing: -0.1,
  },
  body: {
    fontSize:   Typography.base,    // 15
    fontWeight: Typography.regular,
    lineHeight: 15 * Typography.normal,
  },
  bodyMedium: {
    fontSize:   Typography.base,
    fontWeight: Typography.medium,
    lineHeight: 15 * Typography.normal,
  },
  bodySemibold: {
    fontSize:   Typography.base,
    fontWeight: Typography.semibold,
    lineHeight: 15 * Typography.normal,
  },
  label: {
    fontSize:   Typography.sm,      // 13
    fontWeight: Typography.medium,
    lineHeight: 13 * Typography.normal,
  },
  labelBold: {
    fontSize:   Typography.sm,
    fontWeight: Typography.semibold,
    lineHeight: 13 * Typography.normal,
  },
  caption: {
    fontSize:   Typography.xs,      // 11
    fontWeight: Typography.regular,
    lineHeight: 11 * Typography.relaxed,
  },
  code: {
    fontFamily: Fonts?.mono,
    fontSize:   Typography.sm,
    fontWeight: Platform.select({ android: Typography.bold }) ?? Typography.medium,
    lineHeight: 13 * Typography.relaxed,
  },
});
