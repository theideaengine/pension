"use client";

// =============================================================================
// HealthcareProjections Component - Future healthcare cost projections
// =============================================================================

import { useState, useEffect } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  Slider,
  Tooltip,
} from "@mui/material";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import InfoIcon from "@mui/icons-material/Info";
import { themeColors } from "@/lib/theme-constants";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { requestJson } from "@/lib/client-api";

interface Projection {
  year: number;
  projectedCost: number;
  cumulativeCost: number;
  retirementProjectedCost: number;
}

interface ProjectionsData {
  currency: string;
  baseAnnualCost: number;
  baseFromThisYear: boolean;
  inflationRate: number;
  projections: Projection[];
  totalProjectedCost: number;
  assumptions: {
    healthcareInflationRate: number;
    retirementCostMultiplier: number;
    note: string;
  };
}

export function HealthcareProjections() {
  const money = useMoney();
  const notice = useNotice();
  const [data, setData] = useState<ProjectionsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [years, setYears] = useState(10);
  const [inflation, setInflation] = useState(3.5);

  useEffect(() => {
    const fetchProjections = async () => {
      try {
        const result = await requestJson<ProjectionsData>(
          `/api/healthcare/projections?years=${years}&inflation=${inflation}`,
          undefined,
          "Could not load the cost projection",
        );
        setData(result);
        notice.clear();
      } catch (error) {
        notice.fail(error, "Could not load the cost projection. Reload the page to try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchProjections();
  }, [years, inflation]);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
        <CircularProgress sx={{ color: themeColors.primary }} />
      </Box>
    );
  }

  if (!data) {
    return <PageNotice message={notice.message} onClose={notice.clear} />;
  }

  if (data.baseAnnualCost === 0) {
    return (
      <Card sx={{ bgcolor: themeColors.surface }}>
        <CardContent>
          <Typography variant="h5" sx={{ color: themeColors.textPrimary, mb: 1 }}>
            Healthcare Cost Projections
          </Typography>
          <Typography variant="body2" sx={{ color: themeColors.textSecondary }}>
            Enter your healthcare expenses in {data.currency} first. The projection starts from what you pay today.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  const maxCost = Math.max(
    ...data.projections.map((p) => p.retirementProjectedCost),
  );

  return (
    <Card sx={{ bgcolor: themeColors.surface }}>
      <CardContent>
        <PageNotice message={notice.message} onClose={notice.clear} />
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 3 }}>
          <TrendingUpIcon sx={{ color: themeColors.primary, fontSize: 32 }} />
          <Typography variant="h5" sx={{ color: themeColors.textPrimary }}>
            Healthcare Cost Projections
          </Typography>
          <Tooltip title={data.assumptions.note}>
            <InfoIcon sx={{ color: themeColors.textSecondary, fontSize: 20 }} />
          </Tooltip>
        </Box>

        {/* Summary */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 2,
            mb: 4,
          }}
        >
          <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary }}
            >
              {data.baseFromThisYear ? "Entered So Far This Year" : "Current Annual Cost"}
            </Typography>
            <Typography
              variant="h5"
              sx={{ color: themeColors.textPrimary, fontWeight: 600 }}
            >
              {money.format(data.baseAnnualCost, data.currency, 0)}
            </Typography>
          </Box>
          <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary }}
            >
              Projected in {years} Years
            </Typography>
            <Typography
              variant="h5"
              sx={{ color: themeColors.primary, fontWeight: 600 }}
            >
              {data.projections[years] ? money.format(data.projections[years].retirementProjectedCost, data.currency, 0) : "-"}
            </Typography>
          </Box>
          <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary }}
            >
              Total Over {years} Years
            </Typography>
            <Typography
              variant="h5"
              sx={{ color: themeColors.secondary, fontWeight: 600 }}
            >
              {money.format(data.totalProjectedCost, data.currency, 0)}
            </Typography>
          </Box>
        </Box>

        {/* Controls */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 4,
            mb: 4,
          }}
        >
          <Box>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary, mb: 1 }}
            >
              Projection Period: {years} years
            </Typography>
            <Slider
              value={years}
              onChange={(_, value) => setYears(value as number)}
              min={5}
              max={30}
              step={5}
              marks
              sx={{
                color: themeColors.primary,
                "& .MuiSlider-markLabel": { color: themeColors.textSecondary },
              }}
            />
          </Box>
          <Box>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary, mb: 1 }}
            >
              Healthcare Inflation: {inflation}%
            </Typography>
            <Slider
              value={inflation}
              onChange={(_, value) => setInflation(value as number)}
              min={2}
              max={8}
              step={0.5}
              marks
              sx={{
                color: themeColors.primary,
                "& .MuiSlider-markLabel": { color: themeColors.textSecondary },
              }}
            />
          </Box>
        </Box>

        {/* Visual Chart */}
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="subtitle2"
            sx={{ color: themeColors.textSecondary, mb: 2 }}
          >
            Annual Healthcare Cost Projection
          </Typography>
          <Box
            sx={{
              display: "flex",
              alignItems: "flex-end",
              gap: 0.5,
              height: 200,
            }}
          >
            {data.projections.slice(0, years + 1).map((projection, index) => {
              const height =
                (projection.retirementProjectedCost / maxCost) * 180;
              const isRaised = index >= 10;

              return (
                <Tooltip
                  key={projection.year}
                  title={`${projection.year}: ${money.format(projection.retirementProjectedCost, data.currency, 0)}${isRaised ? " (with the 1.5x assumption)" : ""}`}
                >
                  <Box
                    sx={{
                      flex: 1,
                      height: `${height}px`,
                      bgcolor: isRaised
                        ? themeColors.secondary
                        : themeColors.primary,
                      borderRadius: "4px 4px 0 0",
                      transition: "background-color 0.2s, border-color 0.2s",
                      "&:hover": {
                        opacity: 0.8,
                        transform: "scaleY(1.02)",
                      },
                    }}
                  />
                </Tooltip>
              );
            })}
          </Box>
          <Box sx={{ display: "flex", justifyContent: "space-between", mt: 1 }}>
            <Typography
              variant="caption"
              sx={{ color: themeColors.textSecondary }}
            >
              {new Date().getFullYear()}
            </Typography>
            <Typography
              variant="caption"
              sx={{ color: themeColors.textSecondary }}
            >
              {new Date().getFullYear() + years}
            </Typography>
          </Box>
        </Box>

        {/* Legend */}
        <Box sx={{ display: "flex", gap: 3 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 12,
                height: 12,
                bgcolor: themeColors.primary,
                borderRadius: 1,
              }}
            />
            <Typography
              variant="caption"
              sx={{ color: themeColors.textSecondary }}
            >
              First 10 years
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
              sx={{
                width: 12,
                height: 12,
                bgcolor: themeColors.secondary,
                borderRadius: 1,
              }}
            />
            <Typography
              variant="caption"
              sx={{ color: themeColors.textSecondary }}
            >
              From year 10 (1.5x, an assumption)
            </Typography>
          </Box>
        </Box>

        {/* Assumptions */}
        <Box
          sx={{ mt: 3, p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}
        >
          <Typography
            variant="caption"
            sx={{ color: themeColors.textSecondary }}
          >
            <strong>Assumptions:</strong> Healthcare inflation at{" "}
            {data.assumptions.healthcareInflationRate}%, costs are
            assumed to be{" "}
            {((data.assumptions.retirementCostMultiplier - 1) * 100).toFixed(0)}
            % higher from year 10 on, whatever your age. {data.assumptions.note}.
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}
