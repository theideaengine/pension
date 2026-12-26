import type { Config } from "tailwindcss";

// Colours come from the CSS variables written from src/theme/tokens.ts.
const config: Config = {
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        surface: "var(--surface)",
        line: "var(--line)",
        ink: "var(--text)",
        "ink-soft": "var(--text-soft)",
        "ink-muted": "var(--text-muted)",
        primary: "var(--primary)",
        positive: "var(--positive)",
        negative: "var(--negative)",
        warning: "var(--warning)",
      },
      fontFamily: { sans: ["var(--font)"] },
    },
  },
  plugins: [],
};

export default config;
