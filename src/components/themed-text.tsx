import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, Typography, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type TextVariant =
  | 'display'      // 28px semibold — used very sparingly
  | 'title'        // 22px semibold — screen titles
  | 'heading'      // 18px semibold — section headings
  | 'subheading'   // 15px medium
  | 'body'         // 14px regular — default
  | 'bodyMedium'   // 14px medium
  | 'bodySemibold' // 14px semibold
  | 'label'        // 13px medium — labels, captions
  | 'labelBold'    // 13px semibold
  | 'caption'      // 11px regular — metadata
  | 'code';        // monospace 12px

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

const sansFont = Fonts?.sans ? { fontFamily: Fonts.sans } : {};

const variantStyles = StyleSheet.create({
  display: {
    ...sansFont,
    fontSize:      28,
    fontWeight:    Typography.semibold,
    lineHeight:    34,
    letterSpacing: -0.5,
  },
  title: {
    ...sansFont,
    fontSize:      22,
    fontWeight:    Typography.semibold,
    lineHeight:    28,
    letterSpacing: -0.35,
  },
  heading: {
    ...sansFont,
    fontSize:      18,
    fontWeight:    Typography.semibold,
    lineHeight:    24,
    letterSpacing: -0.2,
  },
  subheading: {
    ...sansFont,
    fontSize:      15,
    fontWeight:    Typography.medium,
    lineHeight:    21,
    letterSpacing: -0.1,
  },
  body: {
    ...sansFont,
    fontSize:      14,
    fontWeight:    Typography.regular,
    lineHeight:    21,
  },
  bodyMedium: {
    ...sansFont,
    fontSize:      14,
    fontWeight:    Typography.medium,
    lineHeight:    21,
  },
  bodySemibold: {
    ...sansFont,
    fontSize:      14,
    fontWeight:    Typography.semibold,
    lineHeight:    21,
  },
  label: {
    ...sansFont,
    fontSize:      13,
    fontWeight:    Typography.medium,
    lineHeight:    18,
  },
  labelBold: {
    ...sansFont,
    fontSize:      13,
    fontWeight:    Typography.semibold,
    lineHeight:    18,
  },
  caption: {
    ...sansFont,
    fontSize:      11,
    fontWeight:    Typography.regular,
    lineHeight:    16,
  },
  code: {
    fontFamily: Fonts?.mono,
    fontSize:   12,
    fontWeight: Platform.select({ android: Typography.bold }) ?? Typography.medium,
    lineHeight: 18,
  },
});
