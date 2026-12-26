// Names older pages import. Every value comes from theme/tokens.ts; do not put colours here.

import { tokens } from "@/theme/tokens";

const c = tokens.color;

export const themeColors = {
  primary: c.primary,
  primarySoft: c.primarySoft,
  primaryHover: c.primaryHover,
  background: c.background,
  surfaceRaised: c.surfaceRaised,
  surface: c.surface,
  accent: c.accent,
  secondary: c.secondary,
  textPrimary: c.text,
  textSecondary: c.textSoft,
  textMuted: c.textMuted,
  success: c.positive,
  warning: c.warning,
  error: c.negative,
  line: c.line,
  primaryOn: c.primaryOn,
} as const;

export const cardSurface = {
  background: c.surface,
  border: `1px solid ${c.line}`,
  borderTop: `3px solid ${c.primary}`,
  borderRadius: tokens.radius.large,
  boxShadow: "none",
} as const;

export const chartColors = c.chart;
export type ThemeColors = typeof themeColors;
