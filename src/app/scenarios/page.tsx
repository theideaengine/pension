// =============================================================================
// PENSION - Retirement Scenarios Page
// =============================================================================
// Create and compare retirement scenarios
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
  Slider,
  InputAdornment,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import { themeColors, cardSurface } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { tokens } from "@/theme/tokens";

interface Scenario {
  id: string;
  name: string;
  description: string | null;
  isBaseline: boolean;
  retirementAge: number;
  lifeExpectancy: number;
  currentAge: number;
  annualExpenses: number;
  inflationRate: number;
  expectedReturn: number;
  returnVolatility: number;
  currentPortfolio: number;
  monthlyContribution: number;
  statePensionAge: number | null;
  statePensionAmount: number | null;
  successRate: number | null;
  medianEndingValue: number | null;
  lastSimulatedAt: string | null;
  simulations: Array<{
    id: string;
    successRate: number;
    percentile50: number;
    createdAt: string;
  }>;
}

const initialFormData = {
  name: "",
  description: "",
  isBaseline: false,
  retirementAge: 65,
  lifeExpectancy: 90,
  currentAge: 40,
  annualExpenses: 40000,
  inflationRate: 2.5,
  expectedReturn: 5.0,
  returnVolatility: 15.0,
  currentPortfolio: 100000,
  monthlyContribution: 1000,
  statePensionAge: 67,
  statePensionAmount: 1200,
};

export default function ScenariosPage() {
  const money = useMoney();
  const notice = useNotice();
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(initialFormData);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    fetchScenarios();
  }, []);

  const fetchScenarios = async () => {
    try {
      const data = await requestJson<{ scenarios: Scenario[] }>("/api/scenarios", undefined, "Could not load the scenarios");
      setScenarios(data.scenarios);
      setLoadError(null);
    } catch (err) {
      setLoadError(messageOf(err, "Could not load the scenarios. Reload the page to try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (scenario?: Scenario) => {
    if (scenario) {
      setEditingId(scenario.id);
      setFormData({
        name: scenario.name,
        description: scenario.description || "",
        isBaseline: scenario.isBaseline,
        retirementAge: scenario.retirementAge,
        lifeExpectancy: scenario.lifeExpectancy,
        currentAge: scenario.currentAge,
        annualExpenses: Number(scenario.annualExpenses),
        inflationRate: Number(scenario.inflationRate),
        expectedReturn: Number(scenario.expectedReturn),
        returnVolatility: Number(scenario.returnVolatility),
        currentPortfolio: Number(scenario.currentPortfolio),
        monthlyContribution: Number(scenario.monthlyContribution),
        statePensionAge: scenario.statePensionAge || 67,
        statePensionAmount: scenario.statePensionAmount
          ? Number(scenario.statePensionAmount)
          : 0,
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
    if (!formData.name) {
      setError("Scenario name is required");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const url = editingId ? `/api/scenarios/${editingId}` : "/api/scenarios";
      await requestJson(url, jsonInit(editingId ? "PUT" : "POST", formData), editingId ? "The scenario was not saved" : "The scenario was not added");
      handleCloseDialog();
      fetchScenarios();
    } catch (err) {
      setError(messageOf(err, "The scenario was not saved. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this scenario?")) return;

    try {
      await requestJson(`/api/scenarios/${id}`, jsonInit("DELETE"), "The scenario was not deleted");
      fetchScenarios();
    } catch (err) {
      notice.fail(err, "The scenario was not deleted. Try again.");
    }
  };

  const handleSetBaseline = async (id: string) => {
    try {
      await requestJson(`/api/scenarios/${id}`, jsonInit("PUT", { isBaseline: true }), "The baseline was not changed");
      fetchScenarios();
    } catch (err) {
      notice.fail(err, "The baseline was not changed. Try again.");
    }
  };

  const formatCurrency = (value: number) => money.format(value, money.currency, 0);

  const getSuccessColor = (rate: number | null) => {
    if (rate === null) return themeColors.textMuted;
    if (rate >= 90) return themeColors.success;
    if (rate >= 75) return themeColors.warning;
    return themeColors.error;
  };

  return (
    <AppLayout>
      {loadError && (
        <p role="alert" className="note note-error">
          {loadError}
        </p>
      )}
      <PageNotice message={notice.message} onClose={notice.clear} />
      <Box sx={{ p: 3 }}>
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
              Retirement Scenarios
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary }}
            >
              Create and compare different retirement planning scenarios
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{ background: themeColors.primary }}
          >
            New Scenario
          </Button>
        </Box>

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress />
          </Box>
        ) : scenarios.length === 0 ? (
          <Card sx={{ ...cardSurface }}>
            <CardContent sx={{ textAlign: "center", py: 6 }}>
              <Typography
                variant="h6"
                sx={{ color: themeColors.textSecondary, mb: 2 }}
              >
                No Scenarios Yet
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textMuted, mb: 3 }}
              >
                Create your first retirement scenario to start planning
              </Typography>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => handleOpenDialog()}
                sx={{ background: themeColors.primary }}
              >
                Create Scenario
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Grid container spacing={3}>
            {scenarios.map((scenario) => (
              <Grid
                key={scenario.id}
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
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <Typography
                            variant="h6"
                            sx={{ color: themeColors.textPrimary }}
                          >
                            {scenario.name}
                          </Typography>
                          {scenario.isBaseline && (
                            <Chip
                              label="Baseline"
                              size="small"
                              sx={{
                                bgcolor: tokens.color.lineStrong,
                                color: themeColors.primary,
                                fontSize: "10px",
                              }}
                            />
                          )}
                        </Box>
                        {scenario.description && (
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            {scenario.description}
                          </Typography>
                        )}
                      </Box>
                      <Box sx={{ display: "flex", gap: 0.5 }}>
                        <IconButton
                          size="small"
                          onClick={() => handleSetBaseline(scenario.id)}
                          sx={{
                            color: scenario.isBaseline
                              ? themeColors.primary
                              : themeColors.textMuted,
                          }}
                        >
                          {scenario.isBaseline ? (
                            <StarIcon />
                          ) : (
                            <StarBorderIcon />
                          )}
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleOpenDialog(scenario)}
                          sx={{ color: themeColors.textSecondary }}
                        >
                          <EditIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => handleDelete(scenario.id)}
                          sx={{ color: themeColors.error }}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </Box>
                    </Box>

                    {/* Key Assumptions */}
                    <Grid container spacing={1} sx={{ mb: 2 }}>
                      <Grid size={6}>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Current Age
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: themeColors.textPrimary }}
                        >
                          {scenario.currentAge}
                        </Typography>
                      </Grid>
                      <Grid size={6}>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Retirement Age
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: themeColors.textPrimary }}
                        >
                          {scenario.retirementAge}
                        </Typography>
                      </Grid>
                      <Grid size={6}>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Current Portfolio
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: themeColors.textPrimary }}
                        >
                          {formatCurrency(Number(scenario.currentPortfolio))}
                        </Typography>
                      </Grid>
                      <Grid size={6}>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Monthly Contribution
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: themeColors.textPrimary }}
                        >
                          {formatCurrency(Number(scenario.monthlyContribution))}
                        </Typography>
                      </Grid>
                    </Grid>

                    {/* Simulation Results */}
                    {scenario.successRate !== null ? (
                      <Box
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          bgcolor: tokens.color.line,
                          mb: 2,
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <Box>
                            <Typography
                              variant="caption"
                              sx={{ color: themeColors.textMuted }}
                            >
                              Success Rate
                            </Typography>
                            <Typography
                              variant="h5"
                              sx={{
                                fontWeight: 600,
                                color: getSuccessColor(Number(scenario.successRate)),
                              }}
                            >
                              {Number(scenario.successRate).toFixed(1)}%
                            </Typography>
                          </Box>
                          <Box sx={{ textAlign: "right" }}>
                            <Typography
                              variant="caption"
                              sx={{ color: themeColors.textMuted }}
                            >
                              Median Ending
                            </Typography>
                            <Typography
                              variant="body1"
                              sx={{ color: themeColors.primary, fontWeight: 600 }}
                            >
                              {scenario.medianEndingValue
                                ? formatCurrency(
                                    Number(scenario.medianEndingValue),
                                  )
                                : "-"}
                            </Typography>
                          </Box>
                        </Box>
                      </Box>
                    ) : (
                      <Box
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          bgcolor: tokens.color.line,
                          mb: 2,
                          textAlign: "center",
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Not yet simulated
                        </Typography>
                      </Box>
                    )}

                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<PlayArrowIcon />}
                      href={`/retirement/monte-carlo?scenario=${scenario.id}`}
                      sx={{
                        borderColor: themeColors.secondary,
                        color: themeColors.secondary,
                        "&:hover": {
                          borderColor: themeColors.primary,
                          color: themeColors.primary,
                        },
                      }}
                    >
                      Run Simulation
                    </Button>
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
              },
            }
          }}
        >
          <DialogTitle sx={{ color: themeColors.textPrimary }}>
            {editingId ? "Edit Scenario" : "New Scenario"}
          </DialogTitle>
          <DialogContent>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            <Grid container spacing={3} sx={{ mt: 1 }}>
              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <TextField
                  fullWidth
                  label="Scenario Name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                />
              </Grid>
              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <TextField
                  fullWidth
                  label="Description"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                />
              </Grid>

              {/* Ages */}
              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  Age Assumptions
                </Typography>
              </Grid>
              <Grid size={4}>
                <TextField
                  fullWidth
                  label="Current Age"
                  type="number"
                  value={formData.currentAge}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      currentAge: Number(e.target.value),
                    })
                  }
                />
              </Grid>
              <Grid size={4}>
                <TextField
                  fullWidth
                  label="Retirement Age"
                  type="number"
                  value={formData.retirementAge}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      retirementAge: Number(e.target.value),
                    })
                  }
                />
              </Grid>
              <Grid size={4}>
                <TextField
                  fullWidth
                  label="Life Expectancy"
                  type="number"
                  value={formData.lifeExpectancy}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      lifeExpectancy: Number(e.target.value),
                    })
                  }
                />
              </Grid>

              {/* Financial */}
              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  Financial Assumptions
                </Typography>
              </Grid>
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Current Portfolio"
                  type="number"
                  value={formData.currentPortfolio}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      currentPortfolio: Number(e.target.value),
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
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Monthly Contribution"
                  type="number"
                  value={formData.monthlyContribution}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      monthlyContribution: Number(e.target.value),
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
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Annual Expenses in Retirement"
                  type="number"
                  value={formData.annualExpenses}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      annualExpenses: Number(e.target.value),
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
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Inflation Rate"
                  type="number"
                  value={formData.inflationRate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      inflationRate: Number(e.target.value),
                    })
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

              {/* Returns */}
              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  Return Assumptions
                </Typography>
              </Grid>
              <Grid size={6}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary, mb: 1 }}
                >
                  Expected Return: {formData.expectedReturn}%
                </Typography>
                <Slider
                  value={formData.expectedReturn}
                  onChange={(_, value) =>
                    setFormData({
                      ...formData,
                      expectedReturn: value as number,
                    })
                  }
                  min={0}
                  max={15}
                  step={0.5}
                  marks={[
                    { value: 0, label: "0%" },
                    { value: 7, label: "7%" },
                    { value: 15, label: "15%" },
                  ]}
                  sx={{ color: themeColors.primary }}
                />
              </Grid>
              <Grid size={6}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary, mb: 1 }}
                >
                  Return Volatility: {formData.returnVolatility}%
                </Typography>
                <Slider
                  value={formData.returnVolatility}
                  onChange={(_, value) =>
                    setFormData({
                      ...formData,
                      returnVolatility: value as number,
                    })
                  }
                  min={5}
                  max={30}
                  step={1}
                  marks={[
                    { value: 5, label: "5%" },
                    { value: 15, label: "15%" },
                    { value: 30, label: "30%" },
                  ]}
                  sx={{ color: themeColors.secondary }}
                />
              </Grid>

              {/* State Pension */}
              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  State Pension (Optional)
                </Typography>
              </Grid>
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="State Pension Start Age"
                  type="number"
                  value={formData.statePensionAge}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      statePensionAge: Number(e.target.value),
                    })
                  }
                />
              </Grid>
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Monthly State Pension"
                  type="number"
                  value={formData.statePensionAmount}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      statePensionAmount: Number(e.target.value),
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
                "Create"
              )}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </AppLayout>
  );
}
