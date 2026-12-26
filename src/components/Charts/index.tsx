"use client";

// =============================================================================
// Dynamic Chart Components - Lazy-loaded Recharts wrappers
// =============================================================================
// These components use next/dynamic to lazy-load Recharts, reducing initial bundle size
// by ~300KB. Charts are only loaded when they're actually rendered.
// =============================================================================

import dynamic from "next/dynamic";
import { Box, CircularProgress } from "@mui/material";
import { themeColors } from "@/lib/theme-constants";
import type { ComponentType } from "react";

// Loading fallback for charts
function ChartLoading() {
  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 200,
        color: themeColors.primary,
      }}
    >
      <CircularProgress color="inherit" size={40} />
    </Box>
  );
}

// Dynamically imported chart components
// Using type assertions via unknown to fix next/dynamic + recharts type incompatibilities
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyComponent = ComponentType<any>;

export const DynamicPieChart = dynamic(
  () =>
    import("recharts").then((mod) => mod.PieChart as unknown as AnyComponent),
  { ssr: false, loading: ChartLoading },
);

export const DynamicPie = dynamic(
  () => import("recharts").then((mod) => mod.Pie as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicCell = dynamic(
  () => import("recharts").then((mod) => mod.Cell as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicResponsiveContainer = dynamic(
  () =>
    import("recharts").then(
      (mod) => mod.ResponsiveContainer as unknown as AnyComponent,
    ),
  { ssr: false },
);

export const DynamicTooltip = dynamic(
  () =>
    import("recharts").then((mod) => mod.Tooltip as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicLineChart = dynamic(
  () =>
    import("recharts").then((mod) => mod.LineChart as unknown as AnyComponent),
  { ssr: false, loading: ChartLoading },
);

export const DynamicLine = dynamic(
  () => import("recharts").then((mod) => mod.Line as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicAreaChart = dynamic(
  () =>
    import("recharts").then((mod) => mod.AreaChart as unknown as AnyComponent),
  { ssr: false, loading: ChartLoading },
);

export const DynamicArea = dynamic(
  () => import("recharts").then((mod) => mod.Area as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicBarChart = dynamic(
  () =>
    import("recharts").then((mod) => mod.BarChart as unknown as AnyComponent),
  { ssr: false, loading: ChartLoading },
);

export const DynamicBar = dynamic(
  () => import("recharts").then((mod) => mod.Bar as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicXAxis = dynamic(
  () => import("recharts").then((mod) => mod.XAxis as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicYAxis = dynamic(
  () => import("recharts").then((mod) => mod.YAxis as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicCartesianGrid = dynamic(
  () =>
    import("recharts").then(
      (mod) => mod.CartesianGrid as unknown as AnyComponent,
    ),
  { ssr: false },
);

export const DynamicLegend = dynamic(
  () => import("recharts").then((mod) => mod.Legend as unknown as AnyComponent),
  { ssr: false },
);

export const DynamicReferenceLine = dynamic(
  () =>
    import("recharts").then(
      (mod) => mod.ReferenceLine as unknown as AnyComponent,
    ),
  { ssr: false },
);

// Re-export loading component for custom use
export { ChartLoading };
