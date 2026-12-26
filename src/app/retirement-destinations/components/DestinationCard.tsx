"use client";

import React from "react";
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  IconButton,
  Chip,
  Rating,
  Tooltip,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import HomeIcon from "@mui/icons-material/Home";
import LocalHospitalIcon from "@mui/icons-material/LocalHospital";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import WbSunnyIcon from "@mui/icons-material/WbSunny";
import SecurityIcon from "@mui/icons-material/Security";
import { themeColors, cardSurface } from "@/lib/theme-constants";
import { tokens } from "@/theme/tokens";

interface Destination {
  id: string;
  country: string;
  city: string | null;
  region: string | null;
  costOfLivingIndex: number;
  housingCost: number;
  healthcareCost: number;
  foodCost: number;
  transportCost: number;
  totalMonthlyCost: number;
  climateScore: number | null;
  healthcareScore: number | null;
  safetyScore: number | null;
  taxRate: number | null;
  visaRequired: boolean;
  isShortlisted: boolean;
}

interface DestinationCardProps {
  dest: Destination;
  avgMonthlyCost: number;
  getCountryName: (code: string) => string;
  formatCurrency: (value: number) => string;
  onEdit: () => void;
  onDelete: () => void;
  onToggleShortlist: () => void;
}

function getCostColor(cost: number, avg: number) {
  if (cost < avg * 0.8) return themeColors.success;
  if (cost > avg * 1.2) return themeColors.error;
  return themeColors.warning;
}

export const DestinationCard = React.memo(function DestinationCard({
  dest,
  avgMonthlyCost,
  getCountryName,
  formatCurrency,
  onEdit,
  onDelete,
  onToggleShortlist,
}: DestinationCardProps) {
  return (
    <Card sx={{ ...cardSurface, height: "100%" }}>
      <CardContent>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            mb: 2,
          }}
        >
          <Box>
            <Typography variant="h6" sx={{ color: themeColors.textPrimary }}>
              {dest.city || getCountryName(dest.country)}
            </Typography>
            <Typography variant="caption" sx={{ color: themeColors.textMuted }}>
              {dest.city ? getCountryName(dest.country) : dest.region || ""}
              {dest.region && dest.city ? `, ${dest.region}` : ""}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", gap: 0.5 }}>
            <IconButton
              size="small"
              onClick={onToggleShortlist}
              sx={{
                color: dest.isShortlisted
                  ? themeColors.primary
                  : themeColors.textMuted,
              }}
            >
              {dest.isShortlisted ? <StarIcon /> : <StarBorderIcon />}
            </IconButton>
            <IconButton
              size="small"
              onClick={onEdit}
              sx={{ color: themeColors.textSecondary }}
            >
              <EditIcon />
            </IconButton>
            <IconButton
              size="small"
              onClick={onDelete}
              sx={{ color: themeColors.error }}
            >
              <DeleteIcon />
            </IconButton>
          </Box>
        </Box>

        {/* Total Cost */}
        <Box sx={{ mb: 3 }}>
          <Typography variant="caption" sx={{ color: themeColors.textMuted }}>
            Total Monthly Cost
          </Typography>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 600,
              color: getCostColor(
                Number(dest.totalMonthlyCost),
                avgMonthlyCost,
              ),
            }}
          >
            {formatCurrency(Number(dest.totalMonthlyCost))}
          </Typography>
          <Typography variant="caption" sx={{ color: themeColors.textMuted }}>
            Cost Index: {dest.costOfLivingIndex}
          </Typography>
        </Box>

        {/* Cost Breakdown */}
        <Grid container spacing={1} sx={{ mb: 2 }}>
          <Grid size={6}>
            <Tooltip title="Housing">
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <HomeIcon sx={{ fontSize: 16, color: themeColors.textMuted }} />
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textPrimary }}
                >
                  {formatCurrency(Number(dest.housingCost))}
                </Typography>
              </Box>
            </Tooltip>
          </Grid>
          <Grid size={6}>
            <Tooltip title="Healthcare">
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <LocalHospitalIcon
                  sx={{ fontSize: 16, color: themeColors.textMuted }}
                />
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textPrimary }}
                >
                  {formatCurrency(Number(dest.healthcareCost))}
                </Typography>
              </Box>
            </Tooltip>
          </Grid>
          <Grid size={6}>
            <Tooltip title="Food">
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <RestaurantIcon
                  sx={{ fontSize: 16, color: themeColors.textMuted }}
                />
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textPrimary }}
                >
                  {formatCurrency(Number(dest.foodCost))}
                </Typography>
              </Box>
            </Tooltip>
          </Grid>
          <Grid size={6}>
            <Tooltip title="Transport">
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <DirectionsCarIcon
                  sx={{ fontSize: 16, color: themeColors.textMuted }}
                />
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textPrimary }}
                >
                  {formatCurrency(Number(dest.transportCost))}
                </Typography>
              </Box>
            </Tooltip>
          </Grid>
        </Grid>

        {/* Quality Scores */}
        <Box
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: tokens.color.line,
            mb: 2,
          }}
        >
          <Grid container spacing={1}>
            <Grid size={6}>
              <Tooltip title="Climate">
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <WbSunnyIcon
                    sx={{ fontSize: 14, color: themeColors.warning }}
                  />
                  <Rating
                    value={(dest.climateScore || 0) / 2}
                    readOnly
                    size="small"
                    precision={0.5}
                    max={5}
                  />
                </Box>
              </Tooltip>
            </Grid>
            <Grid size={6}>
              <Tooltip title="Safety">
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <SecurityIcon
                    sx={{ fontSize: 14, color: themeColors.success }}
                  />
                  <Rating
                    value={(dest.safetyScore || 0) / 2}
                    readOnly
                    size="small"
                    precision={0.5}
                    max={5}
                  />
                </Box>
              </Tooltip>
            </Grid>
            <Grid size={6}>
              <Tooltip title="Healthcare">
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <LocalHospitalIcon
                    sx={{ fontSize: 14, color: themeColors.error }}
                  />
                  <Rating
                    value={(dest.healthcareScore || 0) / 2}
                    readOnly
                    size="small"
                    precision={0.5}
                    max={5}
                  />
                </Box>
              </Tooltip>
            </Grid>
            <Grid size={6}>
              <Typography
                variant="caption"
                sx={{ color: themeColors.textMuted }}
              >
                Tax:{" "}
                {dest.taxRate ? `${Number(dest.taxRate).toFixed(0)}%` : "N/A"}
              </Typography>
            </Grid>
          </Grid>
        </Box>

        {dest.visaRequired && (
          <Chip
            label="Visa Required"
            size="small"
            sx={{
              bgcolor: tokens.color.negativeSoft,
              color: themeColors.error,
            }}
          />
        )}
      </CardContent>
    </Card>
  );
});
