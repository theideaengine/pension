// =============================================================================
// PENSION - Retirement Destinations Page
// =============================================================================
// Compare cost of living across retirement destinations
// =============================================================================

"use client";

import { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Button,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Chip,
  CircularProgress,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  InputAdornment,
  Rating,
  Slider,
  Tooltip,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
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
import AppLayout from "@/components/AppLayout";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";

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
  utilitiesCost: number;
  otherCosts: number;
  totalMonthlyCost: number;
  climateScore: number | null;
  healthcareScore: number | null;
  safetyScore: number | null;
  infrastructureScore: number | null;
  taxRate: number | null;
  taxNotes: string | null;
  visaRequired: boolean;
  visaNotes: string | null;
  localCurrency: string;
  exchangeRate: number | null;
  isShortlisted: boolean;
  notes: string | null;
  ranking: number | null;
}

interface Stats {
  count: number;
  shortlistedCount: number;
  avgMonthlyCost: number;
  minMonthlyCost: number;
  maxMonthlyCost: number;
  countries: string[];
}

const initialFormData = {
  country: "",
  city: "",
  region: "",
  costOfLivingIndex: 100,
  housingCost: 0,
  healthcareCost: 0,
  foodCost: 0,
  transportCost: 0,
  utilitiesCost: 0,
  otherCosts: 0,
  climateScore: 5,
  healthcareScore: 5,
  safetyScore: 5,
  infrastructureScore: 5,
  taxRate: 0,
  taxNotes: "",
  visaRequired: false,
  visaNotes: "",
  localCurrency: "EUR",
  exchangeRate: 1,
  isShortlisted: false,
  notes: "",
};

const countryOptions = [
  { code: "AT", name: "Austria", currency: "EUR" },
  { code: "BE", name: "Belgium", currency: "EUR" },
  { code: "CA", name: "Canada", currency: "CAD" },
  { code: "HR", name: "Croatia", currency: "EUR" },
  { code: "CZ", name: "Czechia", currency: "CZK" },
  { code: "DK", name: "Denmark", currency: "DKK" },
  { code: "FR", name: "France", currency: "EUR" },
  { code: "DE", name: "Germany", currency: "EUR" },
  { code: "GR", name: "Greece", currency: "EUR" },
  { code: "HU", name: "Hungary", currency: "HUF" },
  { code: "IE", name: "Ireland", currency: "EUR" },
  { code: "IT", name: "Italy", currency: "EUR" },
  { code: "NL", name: "Netherlands", currency: "EUR" },
  { code: "PL", name: "Poland", currency: "PLN" },
  { code: "PT", name: "Portugal", currency: "EUR" },
  { code: "ES", name: "Spain", currency: "EUR" },
  { code: "SE", name: "Sweden", currency: "SEK" },
  { code: "CH", name: "Switzerland", currency: "CHF" },
  { code: "GB", name: "United Kingdom", currency: "GBP" },
  { code: "US", name: "United States", currency: "USD" },
];

function RetirementDestinationsPageContent() {
  const money = useMoney();
  const notice = useNotice();
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(initialFormData);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showShortlistedOnly, setShowShortlistedOnly] = useState(false);

  useEffect(() => {
    fetchDestinations();
  }, [showShortlistedOnly]);

  const fetchDestinations = async () => {
    try {
      const params = new URLSearchParams();
      if (showShortlistedOnly) params.set("shortlisted", "true");

      const data = await requestJson<{ destinations: Destination[]; stats: Stats }>(`/api/retirement-destinations?${params}`, undefined, "Could not load the places");
      setDestinations(data.destinations);
      setStats(data.stats);
      setLoadError(null);
    } catch (err) {
      setLoadError(messageOf(err, "Could not load the places. Reload the page to try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (destination?: Destination) => {
    if (destination) {
      setEditingId(destination.id);
      setFormData({
        country: destination.country,
        city: destination.city || "",
        region: destination.region || "",
        costOfLivingIndex: destination.costOfLivingIndex,
        housingCost: Number(destination.housingCost),
        healthcareCost: Number(destination.healthcareCost),
        foodCost: Number(destination.foodCost),
        transportCost: Number(destination.transportCost),
        utilitiesCost: Number(destination.utilitiesCost),
        otherCosts: Number(destination.otherCosts),
        climateScore: destination.climateScore || 5,
        healthcareScore: destination.healthcareScore || 5,
        safetyScore: destination.safetyScore || 5,
        infrastructureScore: destination.infrastructureScore || 5,
        taxRate: destination.taxRate ? Number(destination.taxRate) : 0,
        taxNotes: destination.taxNotes || "",
        visaRequired: destination.visaRequired,
        visaNotes: destination.visaNotes || "",
        localCurrency: destination.localCurrency,
        exchangeRate: destination.exchangeRate
          ? Number(destination.exchangeRate)
          : 1,
        isShortlisted: destination.isShortlisted,
        notes: destination.notes || "",
      });
    } else {
      setEditingId(null);
      setFormData(initialFormData);
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingId(null);
    setFormData(initialFormData);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!formData.country) {
      setError("Country is required");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const url = editingId
        ? `/api/retirement-destinations/${editingId}`
        : "/api/retirement-destinations";
      const method = editingId ? "PUT" : "POST";

      await requestJson(url, jsonInit(editingId ? "PUT" : "POST", formData), editingId ? "The place was not saved" : "The place was not added");
      handleCloseDialog();
      fetchDestinations();
    } catch (err) {
      setError(messageOf(err, "The place was not saved. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this destination?")) return;

    try {
      await requestJson(`/api/retirement-destinations/${id}`, jsonInit("DELETE"), "The place was not deleted");
      fetchDestinations();
    } catch (err) {
      notice.fail(err, "The place was not deleted. Try again.");
    }
  };

  const handleToggleShortlist = async (destination: Destination) => {
    try {
      await requestJson(
        `/api/retirement-destinations/${destination.id}`,
        jsonInit("PUT", { isShortlisted: !destination.isShortlisted }),
        "The shortlist was not changed",
      );
      fetchDestinations();
    } catch (err) {
      notice.fail(err, "The shortlist was not changed. Try again.");
    }
  };

  const formatCurrency = (value: number) => money.format(value, money.currency, 0);

  const getCountryName = (code: string) => {
    const country = countryOptions.find((c) => c.code === code);
    return country?.name || code;
  };

  const getCostColor = (cost: number, avg: number) => {
    if (cost < avg * 0.8) return themeColors.success;
    if (cost > avg * 1.2) return themeColors.error;
    return themeColors.warning;
  };

  return (
    <Box>
      {loadError && (
        <p role="alert" className="note note-error">
          {loadError}
        </p>
      )}
      <PageNotice message={notice.message} onClose={notice.clear} />
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 4,
        }}
      >
        <Box>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 600,
              color: "text.primary",
              mb: 1,
            }}
          >
            Places to retire
          </Typography>
          <Typography variant="body2" sx={{ color: themeColors.textSecondary }}>
            Compare the monthly costs of places you add
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 2 }}>
          <Button
            variant={showShortlistedOnly ? "contained" : "outlined"}
            startIcon={<StarIcon />}
            onClick={() => setShowShortlistedOnly(!showShortlistedOnly)}
            sx={{
              borderColor: themeColors.primary,
              color: showShortlistedOnly ? tokens.color.primaryOn : themeColors.primary,
              bgcolor: showShortlistedOnly ? themeColors.primary : "transparent",
            }}
          >
            Shortlisted ({stats?.shortlistedCount || 0})
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{ background: themeColors.primary }}
          >
            Add a place
          </Button>
        </Box>
      </Box>
      {/* Summary Stats */}
      {stats && stats.count > 0 && (
        <Grid container spacing={3} sx={{ mb: 4 }}>
          <Grid
            size={{
              xs: 12,
              sm: 6,
              md: 3
            }}>
            <Card sx={{ ...cardSurface }}>
              <CardContent>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textMuted }}
                >
                  Average Monthly Cost
                </Typography>
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.primary, fontWeight: 600 }}
                >
                  {formatCurrency(stats.avgMonthlyCost)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid
            size={{
              xs: 12,
              sm: 6,
              md: 3
            }}>
            <Card sx={{ ...cardSurface }}>
              <CardContent>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textMuted }}
                >
                  Cheapest Destination
                </Typography>
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.success, fontWeight: 600 }}
                >
                  {formatCurrency(stats.minMonthlyCost)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid
            size={{
              xs: 12,
              sm: 6,
              md: 3
            }}>
            <Card sx={{ ...cardSurface }}>
              <CardContent>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textMuted }}
                >
                  Most Expensive
                </Typography>
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.error, fontWeight: 600 }}
                >
                  {formatCurrency(stats.maxMonthlyCost)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid
            size={{
              xs: 12,
              sm: 6,
              md: 3
            }}>
            <Card sx={{ ...cardSurface }}>
              <CardContent>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textMuted }}
                >
                  Countries Compared
                </Typography>
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.secondary, fontWeight: 600 }}
                >
                  {stats.countries.length}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress />
        </Box>
      ) : destinations.length === 0 ? (
        <Card sx={{ ...cardSurface }}>
          <CardContent sx={{ textAlign: "center", py: 6 }}>
            <Typography
              variant="h6"
              sx={{ color: themeColors.textSecondary, mb: 2 }}
            >
              No places yet
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textMuted, mb: 3 }}
            >
              Add a place to compare its monthly costs
            </Typography>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => handleOpenDialog()}
              sx={{ background: themeColors.primary }}
            >
              Add a place
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Grid container spacing={3}>
          {destinations.map((dest) => (
            <Grid
              key={dest.id}
              size={{
                xs: 12,
                md: 6,
                lg: 4
              }}>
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
                      <Typography
                        variant="h6"
                        sx={{ color: themeColors.textPrimary }}
                      >
                        {dest.city || getCountryName(dest.country)}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ color: themeColors.textMuted }}
                      >
                        {dest.city
                          ? getCountryName(dest.country)
                          : dest.region || ""}
                        {dest.region && dest.city ? `, ${dest.region}` : ""}
                      </Typography>
                    </Box>
                    <Box sx={{ display: "flex", gap: 0.5 }}>
                      <IconButton
                        size="small"
                        onClick={() => handleToggleShortlist(dest)}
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
                        onClick={() => handleOpenDialog(dest)}
                        sx={{ color: themeColors.textSecondary }}
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => handleDelete(dest.id)}
                        sx={{ color: themeColors.error }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </Box>

                  {/* Total Cost */}
                  <Box sx={{ mb: 3 }}>
                    <Typography
                      variant="caption"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Total Monthly Cost
                    </Typography>
                    <Typography
                      variant="h4"
                      sx={{
                        fontWeight: 600,
                        color: stats
                          ? getCostColor(
                              Number(dest.totalMonthlyCost),
                              stats.avgMonthlyCost,
                            )
                          : themeColors.primary,
                      }}
                    >
                      {formatCurrency(Number(dest.totalMonthlyCost))}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Cost Index: {dest.costOfLivingIndex}
                    </Typography>
                  </Box>

                  {/* Cost Breakdown */}
                  <Grid container spacing={1} sx={{ mb: 2 }}>
                    <Grid size={6}>
                      <Tooltip title="Housing">
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <HomeIcon
                            sx={{ fontSize: 16, color: themeColors.textMuted }}
                          />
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
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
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
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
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
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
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
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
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
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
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
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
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
                          {dest.taxRate
                            ? `${Number(dest.taxRate).toFixed(0)}%`
                            : "N/A"}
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
            </Grid>
          ))}
        </Grid>
      )}
      {/* Create/Edit Dialog */}
      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              bgcolor: themeColors.surface,
              backgroundImage: "none",
              maxHeight: "90vh",
            },
          }
        }}
      >
        <DialogTitle sx={{ color: themeColors.textPrimary }}>
          {editingId ? "Edit place" : "Add a place"}
        </DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <Grid container spacing={3} sx={{ mt: 1 }}>
            {/* Location */}
            <Grid
              size={{
                xs: 12,
                md: 4
              }}>
              <FormControl fullWidth>
                <InputLabel>Country</InputLabel>
                <Select
                  value={formData.country}
                  onChange={(e) => {
                    const country = countryOptions.find(
                      (c) => c.code === e.target.value,
                    );
                    setFormData({
                      ...formData,
                      country: e.target.value,
                      localCurrency: country?.currency || "EUR",
                    });
                  }}
                  label="Country"
                  required
                >
                  {countryOptions.map((country) => (
                    <MenuItem key={country.code} value={country.code}>
                      {country.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid
              size={{
                xs: 12,
                md: 4
              }}>
              <TextField
                fullWidth
                label="City"
                value={formData.city}
                onChange={(e) =>
                  setFormData({ ...formData, city: e.target.value })
                }
              />
            </Grid>
            <Grid
              size={{
                xs: 12,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Region"
                value={formData.region}
                onChange={(e) =>
                  setFormData({ ...formData, region: e.target.value })
                }
              />
            </Grid>

            {/* Monthly Costs */}
            <Grid size={12}>
              <Typography
                variant="subtitle2"
                sx={{ color: themeColors.primary, mb: 2 }}
              >
                Monthly costs in {money.currency} (one currency for every place, so they can be compared)
              </Typography>
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Housing"
                type="number"
                value={formData.housingCost}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    housingCost: Number(e.target.value),
                  })
                }
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">{money.symbol}</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Healthcare"
                type="number"
                value={formData.healthcareCost}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    healthcareCost: Number(e.target.value),
                  })
                }
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">{money.symbol}</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Food"
                type="number"
                value={formData.foodCost}
                onChange={(e) =>
                  setFormData({ ...formData, foodCost: Number(e.target.value) })
                }
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">{money.symbol}</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Transport"
                type="number"
                value={formData.transportCost}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    transportCost: Number(e.target.value),
                  })
                }
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">{money.symbol}</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Utilities"
                type="number"
                value={formData.utilitiesCost}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    utilitiesCost: Number(e.target.value),
                  })
                }
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">{money.symbol}</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Other"
                type="number"
                value={formData.otherCosts}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    otherCosts: Number(e.target.value),
                  })
                }
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">{money.symbol}</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>

            {/* Quality Scores */}
            <Grid size={12}>
              <Typography
                variant="subtitle2"
                sx={{ color: themeColors.primary, mb: 2 }}
              >
                Quality Scores (1-10)
              </Typography>
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 3
              }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary, mb: 1 }}
              >
                Climate: {formData.climateScore}
              </Typography>
              <Slider
                value={formData.climateScore}
                onChange={(_, value) =>
                  setFormData({ ...formData, climateScore: value as number })
                }
                min={1}
                max={10}
                sx={{ color: themeColors.warning }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 3
              }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary, mb: 1 }}
              >
                Healthcare: {formData.healthcareScore}
              </Typography>
              <Slider
                value={formData.healthcareScore}
                onChange={(_, value) =>
                  setFormData({ ...formData, healthcareScore: value as number })
                }
                min={1}
                max={10}
                sx={{ color: themeColors.error }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 3
              }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary, mb: 1 }}
              >
                Safety: {formData.safetyScore}
              </Typography>
              <Slider
                value={formData.safetyScore}
                onChange={(_, value) =>
                  setFormData({ ...formData, safetyScore: value as number })
                }
                min={1}
                max={10}
                sx={{ color: themeColors.success }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 3
              }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary, mb: 1 }}
              >
                Infrastructure: {formData.infrastructureScore}
              </Typography>
              <Slider
                value={formData.infrastructureScore}
                onChange={(_, value) =>
                  setFormData({
                    ...formData,
                    infrastructureScore: value as number,
                  })
                }
                min={1}
                max={10}
                sx={{ color: themeColors.accent }}
              />
            </Grid>

            {/* Tax & Visa */}
            <Grid size={12}>
              <Typography
                variant="subtitle2"
                sx={{ color: themeColors.primary, mb: 2 }}
              >
                Tax & Immigration
              </Typography>
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Tax Rate"
                type="number"
                value={formData.taxRate}
                onChange={(e) =>
                  setFormData({ ...formData, taxRate: Number(e.target.value) })
                }
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">%</InputAdornment>
                    ),
                  }
                }}
              />
            </Grid>
            <Grid
              size={{
                xs: 6,
                md: 4
              }}>
              <FormControl fullWidth>
                <InputLabel>Visa Required</InputLabel>
                <Select
                  value={formData.visaRequired ? "yes" : "no"}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      visaRequired: e.target.value === "yes",
                    })
                  }
                  label="Visa Required"
                >
                  <MenuItem value="no">No</MenuItem>
                  <MenuItem value="yes">Yes</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid
              size={{
                xs: 12,
                md: 4
              }}>
              <TextField
                fullWidth
                label="Cost of Living Index"
                type="number"
                value={formData.costOfLivingIndex}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    costOfLivingIndex: Number(e.target.value),
                  })
                }
                helperText="100 = baseline"
              />
            </Grid>

            {/* Notes */}
            <Grid size={12}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Notes"
                value={formData.notes}
                onChange={(e) =>
                  setFormData({ ...formData, notes: e.target.value })
                }
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button
            onClick={handleCloseDialog}
            sx={{ color: themeColors.textSecondary }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={submitting}
            sx={{ background: themeColors.primary }}
          >
            {submitting ? (
              <CircularProgress size={20} />
            ) : editingId ? (
              "Update"
            ) : (
              "Add"
            )}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default function RetirementDestinationsPage() {
  return (
    <AppLayout>
      <RetirementDestinationsPageContent />
    </AppLayout>
  );
}
