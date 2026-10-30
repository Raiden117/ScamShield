import { View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  /**
   * Which design-token surface color to use as backgroundColor.
   *
   * Hierarchy (dark mode, low → high elevation):
   *   background → surface → surfaceSecondary → surfaceElevated
   *
   * Or pass any ThemeColor key for full flexibility.
   *
   * Defaults to 'background'.
   */
  surface?: ThemeColor;

  /**
   * @deprecated Use `surface` instead. Kept for backwards compat.
   */
  type?: ThemeColor;

  /**
   * Convenience: when true, backgroundColor is not applied.
   * Useful for transparent wrappers.
   */
  transparent?: boolean;
};

export function ThemedView({
  style,
  surface,
  type,
  transparent,
  ...otherProps
}: ThemedViewProps) {
  const theme = useTheme();

  if (transparent) {
    return <View style={style} {...otherProps} />;
  }

  // `surface` takes priority; fall back to legacy `type`; default 'background'
  const colorKey: ThemeColor = surface ?? type ?? 'background';

  return (
    <View
      style={[{ backgroundColor: theme[colorKey] }, style]}
      {...otherProps}
    />
  );
}
