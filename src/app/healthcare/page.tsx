"use client";

// =============================================================================
// Healthcare Page - Track and project healthcare expenses
// =============================================================================

import { Box, Typography } from "@mui/material";
import {
  HealthcareExpenses,
  HealthcareProjections,
} from "@/components/Healthcare";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";

export default function HealthcarePage() {
  return (
    <AppLayout>
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" sx={{ color: themeColors.textPrimary, mb: 1 }}>
          Healthcare Planning
        </Typography>
        <Typography sx={{ color: themeColors.textSecondary, mb: 4 }}>
          Track healthcare expenses and project future costs for retirement
          planning
        </Typography>

        <Box sx={{ display: "grid", gap: 3 }}>
          <HealthcareExpenses />
          <HealthcareProjections />
        </Box>
      </Box>
    </AppLayout>
  );
}
