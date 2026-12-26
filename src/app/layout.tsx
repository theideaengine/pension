import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { pensionTheme } from "@/theme/theme";
import { cssVariables, tokens } from "@/theme/tokens";
import { CurrencyProvider } from "@/components/CurrencyProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { template: "%s | Pension planner", default: "Pension planner" },
  description: "Self-hosted retirement planner for one household: German and UK state pension estimates, gap analysis, projections.",
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.png", type: "image/png" }] },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: tokens.color.background,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Every page is rendered per request: the script nonce of the Content-Security-Policy (src/proxy.ts) can only
  // be put on pages that are not built ahead of time.
  await connection();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: cssVariables() }} />
      </head>
      <body>
        <AppRouterCacheProvider>
          <ThemeProvider theme={pensionTheme}>
            <CssBaseline />
            <CurrencyProvider>{children}</CurrencyProvider>
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
