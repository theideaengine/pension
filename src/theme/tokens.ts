/**
 * THE one place for colours, radii, spacing, fonts and shadows.
 *
 * To restyle the app, change values here. Nothing else should contain a colour:
 *  - MUI components read them through theme/theme.ts
 *  - CSS and Tailwind classes read them through the CSS variables that cssVariables() writes into the page
 *  - pages import `tokens` or the aliases in lib/theme-constants.ts
 */

export const tokens = {
  color: {
    background: "#edf4f6", // page, pale cool grey-blue
    surface: "#ffffff", // cards
    surfaceRaised: "#e3eef1", // inset rows, chips
    line: "#d3e0e4", // hairlines
    lineStrong: "#b9ccd2",
    text: "#22303a",
    textSoft: "#4f5e67",
    textMuted: "#56646d",
    primary: "#1f6f78", // teal
    primaryHover: "#17565d",
    primarySoft: "#dcebee",
    primaryOn: "#ffffff", // text on primary (5.9:1)
    ground: "#164e56", // side menu
    groundText: "#e6f1f3",
    groundHover: "rgba(255,255,255,0.08)",
    groundActive: "rgba(255,255,255,0.16)",
    groundLine: "rgba(255,255,255,0.15)",
    sun: "#ee5f3a", // coral, used sparingly (menu mark, savings bar)
    accent: "#2d6796",
    accentSoft: "#dde8f2",
    secondary: "#4f5e67",
    secondarySoft: "#e3eef1",
    positive: "#24734f",
    positiveSoft: "#dcebe3",
    warning: "#8a5d0c",
    warningSoft: "#ffffff",
    negative: "#b93a22",
    negativeSoft: "#f6dfda",
    // chart series, in order
    chart: ["#1f6f78", "#ee5f3a", "#2d6796", "#24734f", "#8a5d0c", "#4f5e67"],
  },
  radius: { small: "8px", medium: "12px", large: "14px", pill: "999px" },
  space: { xs: "4px", sm: "8px", md: "16px", lg: "24px", xl: "40px" },
  font: {
    family: "'Outfit Variable', 'Outfit', system-ui, sans-serif",
    sizeBase: "16px",
  },
  shadow: {
    card: "none",
    raised: "0 6px 20px rgba(34,48,58,0.12)",
  },
  layout: { navWidth: "232px", navBreakpoint: "768px", contentMax: "1200px" },
} as const;

export type Tokens = typeof tokens;

/** The CSS custom properties for :root, written once by the root layout. */
export function cssVariables(): string {
  const c = tokens.color;
  const lines: string[] = [
    ["--bg", c.background],
    ["--surface", c.surface],
    ["--surface-raised", c.surfaceRaised],
    ["--line", c.line],
    ["--line-strong", c.lineStrong],
    ["--text", c.text],
    ["--text-soft", c.textSoft],
    ["--text-muted", c.textMuted],
    ["--primary", c.primary],
    ["--primary-hover", c.primaryHover],
    ["--primary-soft", c.primarySoft],
    ["--primary-on", c.primaryOn],
    ["--ground", c.ground],
    ["--ground-text", c.groundText],
    ["--sun", c.sun],
    ["--accent", c.accent],
    ["--accent-soft", c.accentSoft],
    ["--secondary", c.secondary],
    ["--positive", c.positive],
    ["--positive-soft", c.positiveSoft],
    ["--warning", c.warning],
    ["--warning-soft", c.warningSoft],
    ["--negative", c.negative],
    ["--negative-soft", c.negativeSoft],
    ["--radius-s", tokens.radius.small],
    ["--radius-m", tokens.radius.medium],
    ["--radius-l", tokens.radius.large],
    ["--space-xs", tokens.space.xs],
    ["--space-sm", tokens.space.sm],
    ["--space-md", tokens.space.md],
    ["--space-lg", tokens.space.lg],
    ["--space-xl", tokens.space.xl],
    ["--font", tokens.font.family],
    ["--shadow-card", tokens.shadow.card],
    ["--shadow-raised", tokens.shadow.raised],
    ["--nav-width", tokens.layout.navWidth],
    ["--content-max", tokens.layout.contentMax],
  ].map(([k, v]) => `${k}:${v};`);
  return `:root{${lines.join("")}}`;
}
