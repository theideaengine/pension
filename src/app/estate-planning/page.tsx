"use client";

// =============================================================================
// Estate Planning Page - Manage estate documents and beneficiaries
// =============================================================================

import { Box, Typography } from "@mui/material";
import { EstatePlanner, BeneficiaryList } from "@/components/Estate";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";

export default function EstatePlanningPage() {
  return (
    <AppLayout>
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" sx={{ color: themeColors.textPrimary, mb: 1 }}>
          Estate Planning
        </Typography>
        <Typography sx={{ color: themeColors.textSecondary, mb: 4 }}>
          Organize your estate documents, designate beneficiaries, and ensure
          your wishes are documented
        </Typography>

        <Box sx={{ display: "grid", gap: 3 }}>
          <EstatePlanner />
          <BeneficiaryList />
        </Box>
      </Box>
    </AppLayout>
  );
}
