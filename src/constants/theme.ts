/**
 * ScamShield AI — Design Token System
 *
 * Dark-first. Deep slate/charcoal surfaces, cool-white text,
 * a single restrained teal/emerald accent.
 *
 * Color scale is 70–80% neutral, 15–20% surface, 5–10% accent.
 */

import '@/global.css';
import { Platform } from 'react-native';

// ─── Raw Palette (never use directly in UI) ─────────────────────────────────

const Slate = {
  50:  '#F8FAFC',
  100: '#F1F5F9',
  200: '#E2E8F0',
  300: '#CBD5E1',
  400: '#94A3B8',
  500: '#64748B',
  600: '#475569',
  700: '#334155',
  800: '#1E293B',
  850: '#172033',
  900: '#0F172A',
  950: '#090E1A',
} as const;

const Teal = {
  300: '#5EEAD4',
  400: '#2DD4BF',
  500: '#14B8A6',
  600: '#0D9488',
} as const;

const Rose = {
  400: '#FB7185',
  500: '#F43F5E',
} as const;

const Amber = {
  400: '#FBBF24',
  500: '#F59E0B',
} as const;

// ─── Semantic Color Tokens ───────────────────────────────────────────────────

export const Colors = {
  light: {
    // Backgrounds
    background:         '#F8FAFC',
    surface:            '#FFFFFF',
    surfaceSecondary:   '#F1F5F9',
    surfaceElevated:    '#FFFFFF',

    // Text
    text:               '#0F172A',
    textSecondary:      '#475569',
    textTertiary:       '#94A3B8',
    textInverse:        '#FFFFFF',

    // Borders
    border:             '#E2E8F0',
    borderSubtle:       '#F1F5F9',

    // Accent (Cyber Teal/Emerald)
    accent:             '#059669',
    accentSurface:      'rgba(5, 150, 105, 0.08)',
    accentText:         '#047857',

    // Semantic states
    danger:             '#E11D48',
    dangerSurface:      'rgba(225, 29, 72, 0.08)',
    dangerText:         '#BE123C',
    warning:            '#D97706',
    warningSurface:     'rgba(217, 119, 6, 0.08)',
    warningText:        '#B45309',
    safe:               '#059669',
    safeSurface:        'rgba(5, 150, 105, 0.08)',
    safeText:           '#047857',
    info:               '#0284C7',
    infoSurface:        'rgba(2, 132, 199, 0.08)',
    infoText:           '#0369A1',

    // Legacy compat keys (used in ThemedView type prop)
    backgroundElement:  '#FFFFFF',
    backgroundSelected: '#F1F5F9',
    primary:            '#059669',
  },

  dark: {
    // Backgrounds — intentional hierarchy with surgical elevation
    background:         '#070A12',    // Deep obsidian
    surface:            '#0F1626',    // Card layer
    surfaceSecondary:   '#162137',    // Input / raised
    surfaceElevated:    '#1E2C48',    // Highlight / modal

    // Text — crisp, legible, zero harsh eye-strain
    text:               '#F8FAFC',
    textSecondary:      '#94A3B8',
    textTertiary:       '#64748B',
    textInverse:        '#070A12',

    // Borders — ultra subtle 1px precision
    border:             '#1E293B',
    borderSubtle:       '#131C2E',

    // Accent — high-precision cyber emerald
    accent:             '#10B981',
    accentSurface:      'rgba(16, 185, 129, 0.12)',
    accentText:         '#34D399',

    // Semantic states — refined luminance for dark surfaces
    danger:             '#F43F5E',
    dangerSurface:      'rgba(244, 63, 94, 0.12)',
    dangerText:         '#FB7185',
    warning:            '#F59E0B',
    warningSurface:     'rgba(245, 158, 11, 0.12)',
    warningText:        '#FBBF24',
    safe:               '#10B981',
    safeSurface:        'rgba(16, 185, 129, 0.12)',
    safeText:           '#34D399',
    info:               '#0EA5E9',
    infoSurface:        'rgba(14, 165, 233, 0.12)',
    infoText:           '#38BDF8',

    // Legacy compat keys
    backgroundElement:  '#162137',
    backgroundSelected: '#1E2C48',
    primary:            '#10B981',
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
  sm:  6,
  md:  10,
  lg:  14,
  xl:  18,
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

export const MaxContentWidth = 720;
export const ScreenPadding   = Spacing.sp20;
export const BottomTabInset  = Platform.select({ ios: 50, android: 80 }) ?? 0;
