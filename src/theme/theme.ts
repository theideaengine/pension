"use client";

import { createTheme, alpha } from "@mui/material/styles";
import { tokens } from "./tokens";

const c = tokens.color;

export const pensionTheme = createTheme({
  cssVariables: false,
  palette: {
    mode: "light",
    primary: { main: c.primary, dark: c.primaryHover, light: c.primarySoft, contrastText: c.primaryOn },
    secondary: { main: c.secondary },
    background: { default: c.background, paper: c.surface },
    text: { primary: c.text, secondary: c.textSoft },
    success: { main: c.positive },
    warning: { main: c.warning },
    error: { main: c.negative },
    info: { main: c.accent },
    divider: c.line,
  },
  typography: {
    fontFamily: tokens.font.family,
    button: { textTransform: "none", fontWeight: 600 },
    h1: { fontSize: "2rem", fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.01em" },
    h2: { fontSize: "1.5rem", fontWeight: 600, lineHeight: 1.25 },
    h3: { fontSize: "1.25rem", fontWeight: 600, lineHeight: 1.3 },
    h4: { fontSize: "2rem", fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.01em" },
    h5: { fontSize: "1.25rem", fontWeight: 600, lineHeight: 1.3 },
    h6: { fontSize: "1.0625rem", fontWeight: 600, lineHeight: 1.3 },
  },
  shape: { borderRadius: parseInt(tokens.radius.medium, 10) },
  breakpoints: { values: { xs: 0, sm: 600, md: 768, lg: 1024, xl: 1280 } },
  components: {
    MuiCssBaseline: { styleOverrides: { body: { backgroundColor: c.background, color: c.text, fontVariantNumeric: "tabular-nums" } } },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: tokens.radius.small },
        outlined: { borderColor: c.primary, "&:hover": { backgroundColor: alpha(c.primary, 0.08) } },
      },
    },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none", backgroundColor: c.surface } } },
    MuiCard: {
      styleOverrides: {
        root: {
          border: `1px solid ${c.line}`,
          borderTop: `3px solid ${c.primary}`,
          borderRadius: tokens.radius.large,
          boxShadow: "none",
        },
      },
    },
    MuiTableCell: { styleOverrides: { root: { fontVariantNumeric: "tabular-nums" } } },
    MuiChip: { styleOverrides: { root: { borderRadius: tokens.radius.small, backgroundColor: c.surfaceRaised } } },
  },
});

export default pensionTheme;
