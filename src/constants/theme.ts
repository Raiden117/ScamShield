/**
 * ScamShield AI — Design Token System
 *
 * Dark-first cybersecurity workbench palette.
 * Neutral charcoal surfaces, cool-white text, restrained cobalt-blue accent.
 */

import '@/global.css';
import { Platform } from 'react-native';

// ─── Semantic Color Tokens ───────────────────────────────────────────────────

export const Colors = {
  light: {
    // Backgrounds
    background:         '#F6F7F9',
    surface:            '#FFFFFF',
    surfaceSecondary:   '#EEF1F4',
    surfaceElevated:    '#FFFFFF',

    // Text
    text:               '#0F1419',
    textSecondary:      '#4B5563',
    textTertiary:       '#6B7280',
    textInverse:        '#FFFFFF',

    // Borders
    border:             '#DCE1E8',
    borderSubtle:       '#ECEFF3',

    // Accent (Cobalt)
    accent:             '#4A72E8',
    accentSurface:      'rgba(74, 114, 232, 0.10)',
    accentText:         '#3458C6',

    // Semantic states
    danger:             '#D1434B',
    dangerSurface:      'rgba(209, 67, 75, 0.10)',
    dangerText:         '#B42E36',
    warning:            '#C88524',
    warningSurface:     'rgba(200, 133, 36, 0.10)',
    warningText:        '#A46A16',
    safe:               '#259B6C',
    safeSurface:        'rgba(37, 155, 108, 0.10)',
    safeText:           '#1A7B54',
    info:               '#4A72E8',
    infoSurface:        'rgba(74, 114, 232, 0.10)',
    infoText:           '#3458C6',

    // Legacy compat keys (used in ThemedView type prop)
    backgroundElement:  '#EEF1F4',
    backgroundSelected: '#E4E8EE',
    primary:            '#4A72E8',
  },

  dark: {
    // Backgrounds — intentional hierarchy with surgical elevation
    background:         '#0B0D10',
    surface:            '#11151A',
    surfaceSecondary:   '#171C23',
    surfaceElevated:    '#1E242D',

    // Text — crisp, legible, zero harsh eye-strain
    text:               '#F1F3F5',
    textSecondary:      '#929BA8',
    textTertiary:       '#636C79',
    textInverse:        '#0B0D10',

    // Borders — ultra subtle 1px precision
    border:             '#252C35',
    borderSubtle:       '#1A2028',

    // Accent — restrained cybersecurity cobalt
    accent:             '#648CFF',
    accentSurface:      'rgba(100, 140, 255, 0.12)',
    accentText:         '#8AA8FF',

    // Semantic states — refined luminance for dark surfaces
    danger:             '#E45D65',
    dangerSurface:      'rgba(228, 93, 101, 0.12)',
    dangerText:         '#EF7F86',
    warning:            '#E6A94D',
    warningSurface:     'rgba(230, 169, 77, 0.12)',
    warningText:        '#F0BC6E',
    safe:               '#36B985',
    safeSurface:        'rgba(54, 185, 133, 0.12)',
    safeText:           '#4FD19B',
    info:               '#648CFF',
    infoSurface:        'rgba(100, 140, 255, 0.12)',
    infoText:           '#8AA8FF',

    // Legacy compat keys
    backgroundElement:  '#171C23',
    backgroundSelected: '#1E242D',
    primary:            '#648CFF',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

// ─── Typography Scale ────────────────────────────────────────────────────────

export const Typography = {
  // Size
  xs:   11,
  sm:   13,
  base: 15,
  md:   17,
  lg:   20,
  xl:   24,
  '2xl': 28,
  '3xl': 34,

  // Weight
  regular:   '400' as const,
  medium:    '500' as const,
  semibold:  '600' as const,
  bold:      '700' as const,

  // Line heights (ratio)
  tight:   1.2,
  snug:    1.35,
  normal:  1.5,
  relaxed: 1.65,
} as const;

// ─── Spacing System (multiples of 4) ────────────────────────────────────────

export const Spacing = {
  // Named aliases (kept for backwards compat)
  half:  2,
  one:   4,
  two:   8,
  three: 16,
  four:  24,
  five:  32,
  six:   64,

  // Numeric aliases (preferred in new code)
  sp2:   2,
  sp4:   4,
  sp6:   6,
  sp8:   8,
  sp10:  10,
  sp12:  12,
  sp14:  14,
  sp16:  16,
  sp20:  20,
  sp24:  24,
  sp32:  32,
  sp40:  40,
  sp48:  48,
  sp64:  64,
} as const;

// ─── Radius System ───────────────────────────────────────────────────────────

export const Radius = {
  sm:   4,
  md:   8,
  lg:   10,
  xl:   12,
  full: 9999,
} as const;

// ─── Elevation / Shadow ──────────────────────────────────────────────────────

export const Elevation = {
  none: {},
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
} as const;

// ─── Motion / Animation ──────────────────────────────────────────────────────

export const Motion = {
  micro:    100,
  fast:     150,
  standard: 220,
  slow:     350,
} as const;

// ─── Platform Fonts ──────────────────────────────────────────────────────────

export const Fonts = Platform.select({
  ios: {
    sans:    'system-ui',
    serif:   'ui-serif',
    rounded: 'ui-rounded',
    mono:    'ui-monospace',
  },
  default: {
    sans:    'normal',
    serif:   'serif',
    rounded: 'normal',
    mono:    'monospace',
  },
  web: {
    sans:    'var(--font-display)',
    serif:   'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono:    'var(--font-mono)',
  },
});

// ─── Layout ──────────────────────────────────────────────────────────────────

export const MaxContentWidth = 1040;
export const ScreenPadding   = Spacing.sp20;
export const BottomTabInset  = Platform.select({ ios: 50, android: 80 }) ?? 0;
