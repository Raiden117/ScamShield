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
    background:         Slate[100],
    surface:            '#FFFFFF',
    surfaceSecondary:   Slate[200],
    surfaceElevated:    '#FFFFFF',

    // Text
    text:               Slate[900],
    textSecondary:      Slate[500],
    textTertiary:       Slate[400],
    textInverse:        '#FFFFFF',

    // Borders
    border:             Slate[200],
    borderSubtle:       Slate[100],

    // Accent
    accent:             Teal[600],
    accentSurface:      '#CCFBF1', // teal-100
    accentText:         Teal[600],

    // Semantic states
    danger:             Rose[500],
    dangerSurface:      '#FFE4E6', // rose-100
    warning:            Amber[500],
    warningSurface:     '#FEF3C7', // amber-100
    safe:               Teal[600],
    safeSurface:        '#CCFBF1', // teal-100

    // Legacy compat keys (used in ThemedView type prop)
    backgroundElement:  '#FFFFFF',
    backgroundSelected: Slate[200],
    primary:            Teal[600],
  },

  dark: {
    // Backgrounds — intentional hierarchy with subtle elevation
    background:         Slate[950],    // #090E1A — deepest
    surface:            Slate[900],    // #0F172A — card level
    surfaceSecondary:   Slate[800],    // #1E293B — raised
    surfaceElevated:    Slate[700],    // #334155 — highest elevation

    // Text — cool whites, never pure #FFF
    text:               Slate[50],     // #F8FAFC
    textSecondary:      Slate[400],    // #94A3B8
    textTertiary:       Slate[600],    // #475569
    textInverse:        Slate[950],

    // Borders — very subtle
    border:             Slate[700],    // #334155
    borderSubtle:       '#131B2E',     // barely visible

    // Accent — teal, warm and legible on dark
    accent:             Teal[400],     // #2DD4BF
    accentSurface:      '#0D3D38',     // very dark teal surface
    accentText:         Teal[300],     // lighter for text on dark

    // Semantic states — softened for dark backgrounds
    danger:             Rose[400],     // #FB7185
    dangerSurface:      '#3D1219',     // dark rose surface
    warning:            Amber[400],    // #FBBF24
    warningSurface:     '#3D2E00',     // dark amber surface
    safe:               Teal[400],     // #2DD4BF
    safeSurface:        '#0D3D38',     // dark teal surface

    // Legacy compat keys
    backgroundElement:  Slate[800],
    backgroundSelected: Slate[700],
    primary:            Teal[400],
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

export const MaxContentWidth = 680;
export const ScreenPadding   = Spacing.sp20;
export const BottomTabInset  = Platform.select({ ios: 50, android: 80 }) ?? 0;
