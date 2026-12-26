"use client";

// =============================================================================
// Properties Page - Real estate portfolio management
// =============================================================================

import { Box, Typography } from "@mui/material";
import { PropertyList } from "@/components/Properties";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";

export default function PropertiesPage() {
  return (
    <AppLayout>
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" sx={{ color: themeColors.textPrimary, mb: 1 }}>
          Real Estate
        </Typography>
        <Typography sx={{ color: themeColors.textSecondary, mb: 4 }}>
          Track your property portfolio, mortgages, rental income, and equity
          growth
        </Typography>

        <PropertyList />
      </Box>
    </AppLayout>
  );
}
