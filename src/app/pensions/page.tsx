// =============================================================================
// PENSION - Pensions Tracking Page
// =============================================================================
// Track all pension accounts (state, occupational, private)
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
  LinearProgress,
  Tab,
  Tabs,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import BusinessIcon from "@mui/icons-material/Business";
import PersonIcon from "@mui/icons-material/Person";
import EuroIcon from "@mui/icons-material/Euro";
import { themeColors, cardSurface } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import StatePensionsSection from "@/components/pensions/StatePensionsSection";
import { tokens } from "@/theme/tokens";
import { ConfirmDelete, PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES } from "@/lib/display-currency";

interface Pension {
  id: string;
  name: string;
  type: string;
  provider: string | null;
  policyNumber: string | null;
  country: string;
  currency: string;
  currentValue: number;
  totalContributions: number;
  employerContributions: number;
  monthlyContribution: number | null;
  projectedValue: number | null;
  projectedMonthlyPayout: number | null;
  startDate: string;
  vestingDate: string | null;
  retirementAge: number | null;
  payoutStartAge: number | null;
  status: string;
  isVested: boolean;
}

interface Totals {
  currency: string;
  currencies: string[];
  totalCurrentValue: number;
  totalContributions: number;
  totalEmployerContributions: number;
  totalProjectedValue: number;
  totalProjectedMonthlyPayout: number;
  count: number;
  byType: Record<string, number>;
  byStatus: Record<string, number>;
}

const pensionTypes = [
  {
    value: "STATE_PENSION",
    label: "State Pension",
    icon: <AccountBalanceIcon />,
  },
  {
    value: "OCCUPATIONAL",
    label: "Occupational Pension",
    icon: <BusinessIcon />,
  },
  { value: "PRIVATE", label: "Private Pension", icon: <PersonIcon /> },
  { value: "RIESTER", label: "Riester-Rente (DE)", icon: <EuroIcon /> },
  { value: "RUERUP", label: "Rürup/Basisrente (DE)", icon: <EuroIcon /> },
  { value: "SIPP", label: "SIPP (UK)", icon: <EuroIcon /> },
  {
    value: "DEFINED_BENEFIT",
    label: "Defined Benefit",
    icon: <BusinessIcon />,
  },
  {
    value: "DEFINED_CONTRIBUTION",
    label: "Defined Contribution",
    icon: <BusinessIcon />,
  },
  { value: "ANNUITY", label: "Annuity", icon: <EuroIcon /> },
  { value: "OTHER", label: "Other", icon: <EuroIcon /> },
];

const pensionStatuses = [
  { value: "ACTIVE", label: "Active", color: themeColors.success },
  { value: "PAID_UP", label: "Paid Up", color: themeColors.warning },
  { value: "IN_PAYMENT", label: "In Payment", color: themeColors.accent },
  { value: "TRANSFERRED", label: "Transferred", color: themeColors.textMuted },
  { value: "CLOSED", label: "Closed", color: themeColors.error },
];

const initialFormData = {
  name: "",
  type: "PRIVATE" as string,
  provider: "",
  policyNumber: "",
  country: "OTHER",
  currency: "",
  currentValue: 0,
  totalContributions: 0,
  employerContributions: 0,
  monthlyContribution: 0,
  projectedValue: 0,
  projectedMonthlyPayout: 0,
  startDate: new Date().toISOString().split("T")[0],
  vestingDate: "",
  retirementAge: 67,
  payoutStartAge: 67,
  status: "ACTIVE" as string,
  isVested: false,
};

export default function PensionsPage() {
  const money = useMoney();
  const notice = useNotice();
  const [deleteTarget, setDeleteTarget] = useState<Pension | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pensions, setPensions] = useState<Pension[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(initialFormData);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>("all");

  useEffect(() => {
    fetchPensions();
  }, []);

  const fetchPensions = async () => {
    try {
      const data = await requestJson<{ pensions: Pension[]; totals: Totals }>("/api/pensions", undefined, "Could not load the pensions");
      setPensions(data.pensions);
      setTotals(data.totals);
      setLoadError(null);
    } catch (err) {
      setLoadError(messageOf(err, "Could not load the pensions. Reload the page to try again."));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (pension?: Pension) => {
    if (pension) {
      setEditingId(pension.id);
      setFormData({
        name: pension.name,
        type: pension.type,
        provider: pension.provider || "",
        policyNumber: pension.policyNumber || "",
        country: pension.country,
        currency: pension.currency,
        currentValue: Number(pension.currentValue),
        totalContributions: Number(pension.totalContributions),
        employerContributions: Number(pension.employerContributions),
        monthlyContribution: pension.monthlyContribution
          ? Number(pension.monthlyContribution)
          : 0,
        projectedValue: pension.projectedValue
          ? Number(pension.projectedValue)
          : 0,
        projectedMonthlyPayout: pension.projectedMonthlyPayout
          ? Number(pension.projectedMonthlyPayout)
          : 0,
        startDate: pension.startDate.split("T")[0],
        vestingDate: pension.vestingDate
          ? pension.vestingDate.split("T")[0]
          : "",
        retirementAge: pension.retirementAge || 67,
        payoutStartAge: pension.payoutStartAge || 67,
        status: pension.status,
        isVested: pension.isVested,
      });
    } else {
      setEditingId(null);
      setFormData({ ...initialFormData, currency: money.currency });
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
      setError("Pension name is required");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const url = editingId ? `/api/pensions/${editingId}` : "/api/pensions";
      await requestJson(
        url,
        jsonInit(editingId ? "PUT" : "POST", { ...formData, currency: formData.currency || money.currency, vestingDate: formData.vestingDate || null }),
        editingId ? "The pension was not saved" : "The pension was not added",
      );
      handleCloseDialog();
      fetchPensions();
    } catch (err) {
      setError(messageOf(err, "The pension was not saved. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await requestJson(`/api/pensions/${deleteTarget.id}`, jsonInit("DELETE"), "The pension was not deleted");
      setDeleteTarget(null);
      await fetchPensions();
    } catch (err) {
      setDeleteError(messageOf(err, "The pension was not deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (value: number, currency: string = money.currency) => money.format(value, currency, 0);

  const getTypeIcon = (type: string) => {
    const found = pensionTypes.find((t) => t.value === type);
    return found?.icon || <EuroIcon />;
  };

  const getStatusColor = (status: string) => {
    const found = pensionStatuses.find((s) => s.value === status);
    return found?.color || themeColors.textMuted;
  };

  const filteredPensions =
    filterType === "all"
      ? pensions
      : pensions.filter((p) => p.type === filterType);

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
              Pension Tracking
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: themeColors.textSecondary }}
            >
              Track all your pension accounts in one place
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{ background: themeColors.primary }}
          >
            Add Pension
          </Button>
        </Box>

        <StatePensionsSection />

        {totals && totals.currencies.length > 1 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            You have pensions in {totals.currencies.join(", ")}. The totals below are for {totals.currency} only: currencies are never added together.
          </Alert>
        )}

        {/* Summary Cards */}
        {totals && (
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
                    Total Current Value
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ color: themeColors.primary, fontWeight: 600 }}
                  >
                    {formatCurrency(totals.totalCurrentValue, totals.currency)}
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
                    Total Contributions
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ color: themeColors.accent, fontWeight: 600 }}
                  >
                    {formatCurrency(totals.totalContributions, totals.currency)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: themeColors.textMuted }}
                  >
                    (+ {formatCurrency(totals.totalEmployerContributions, totals.currency)}{" "}
                    employer)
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
                    Projected Value
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ color: themeColors.success, fontWeight: 600 }}
                  >
                    {formatCurrency(totals.totalProjectedValue, totals.currency)}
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
                    Projected Monthly Payout
                  </Typography>
                  <Typography
                    variant="h4"
                    sx={{ color: themeColors.secondary, fontWeight: 600 }}
                  >
                    {formatCurrency(totals.totalProjectedMonthlyPayout, totals.currency)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}

        {/* Filter Tabs */}
        <Box sx={{ mb: 3 }}>
          <Tabs
            value={filterType}
            onChange={(_, value) => setFilterType(value)}
            sx={{
              "& .MuiTab-root": { color: themeColors.textSecondary },
              "& .Mui-selected": { color: themeColors.primary },
              "& .MuiTabs-indicator": { bgcolor: themeColors.primary },
            }}
          >
            <Tab label="All" value="all" />
            <Tab label="State" value="STATE_PENSION" />
            <Tab label="Occupational" value="OCCUPATIONAL" />
            <Tab label="Private" value="PRIVATE" />
            <Tab label="Riester/Rürup" value="RIESTER" />
          </Tabs>
        </Box>

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress />
          </Box>
        ) : filteredPensions.length === 0 ? (
          <Card sx={{ ...cardSurface }}>
            <CardContent sx={{ textAlign: "center", py: 6 }}>
              <Typography
                variant="h6"
                sx={{ color: themeColors.textSecondary, mb: 2 }}
              >
                No Pensions Found
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textMuted, mb: 3 }}
              >
                No pensions yet. Add one, or save a calculation.
              </Typography>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => handleOpenDialog()}
                sx={{ background: themeColors.primary }}
              >
                Add Pension
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Grid container spacing={3}>
            {filteredPensions.map((pension) => (
              <Grid
                key={pension.id}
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
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 2 }}
                      >
                        <Box
                          sx={{
                            width: 40,
                            height: 40,
                            borderRadius: 2,
                            bgcolor: tokens.color.lineStrong,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: themeColors.primary,
                          }}
                        >
                          {getTypeIcon(pension.type)}
                        </Box>
                        <Box>
                          <Typography
                            variant="h6"
                            sx={{ color: themeColors.textPrimary }}
                          >
                            {pension.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            {pension.provider ||
                              pensionTypes.find((t) => t.value === pension.type)
                                ?.label}
                          </Typography>
                        </Box>
                      </Box>
                      <Box sx={{ display: "flex", gap: 0.5 }}>
                        <IconButton
                          size="small"
                          onClick={() => handleOpenDialog(pension)}
                          sx={{ color: themeColors.textSecondary }}
                        >
                          <EditIcon />
                        </IconButton>
                        <IconButton
                          size="small"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(pension);
                          }}
                          sx={{ color: themeColors.error }}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </Box>
                    </Box>

                    <Box sx={{ mb: 2 }}>
                      <Chip
                        label={
                          pensionStatuses.find(
                            (s) => s.value === pension.status,
                          )?.label || pension.status
                        }
                        size="small"
                        sx={{
                          bgcolor: `${getStatusColor(pension.status)}20`,
                          color: getStatusColor(pension.status),
                          mr: 1,
                        }}
                      />
                      {pension.isVested && (
                        <Chip
                          label="Vested"
                          size="small"
                          sx={{
                            bgcolor: tokens.color.positiveSoft,
                            color: themeColors.success,
                          }}
                        />
                      )}
                    </Box>

                    <Box sx={{ mb: 2 }}>
                      <Typography
                        variant="caption"
                        sx={{ color: themeColors.textMuted }}
                      >
                        Current Value
                      </Typography>
                      <Typography
                        variant="h5"
                        sx={{ color: themeColors.primary, fontWeight: 600 }}
                      >
                        {formatCurrency(Number(pension.currentValue), pension.currency)}
                      </Typography>
                    </Box>

                    <Grid container spacing={1} sx={{ mb: 2 }}>
                      <Grid size={6}>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Total Contributed
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: themeColors.textPrimary }}
                        >
                          {formatCurrency(Number(pension.totalContributions), pension.currency)}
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
                          {pension.monthlyContribution
                            ? formatCurrency(
                                Number(pension.monthlyContribution),
                                pension.currency,
                              )
                            : "-"}
                        </Typography>
                      </Grid>
                    </Grid>

                    {pension.projectedMonthlyPayout && (
                      <Box
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          bgcolor: tokens.color.line,
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Projected Monthly Payout (Age {pension.payoutStartAge}
                          )
                        </Typography>
                        <Typography
                          variant="h6"
                          sx={{ color: themeColors.success, fontWeight: 600 }}
                        >
                          {formatCurrency(
                            Number(pension.projectedMonthlyPayout),
                            pension.currency,
                          )}
                        </Typography>
                      </Box>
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
              },
            }
          }}
        >
          <DialogTitle sx={{ color: themeColors.textPrimary }}>
            {editingId ? "Edit Pension" : "Add Pension"}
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
                  label="Pension Name"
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
                <FormControl fullWidth>
                  <InputLabel>Type</InputLabel>
                  <Select
                    value={formData.type}
                    onChange={(e) =>
                      setFormData({ ...formData, type: e.target.value })
                    }
                    label="Type"
                  >
                    {pensionTypes.map((type) => (
                      <MenuItem key={type.value} value={type.value}>
                        {type.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <TextField
                  fullWidth
                  label="Provider"
                  value={formData.provider}
                  onChange={(e) =>
                    setFormData({ ...formData, provider: e.target.value })
                  }
                />
              </Grid>
              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <TextField
                  fullWidth
                  label="Policy Number"
                  value={formData.policyNumber}
                  onChange={(e) =>
                    setFormData({ ...formData, policyNumber: e.target.value })
                  }
                />
              </Grid>

              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <FormControl fullWidth>
                  <InputLabel>Currency</InputLabel>
                  <Select
                    value={formData.currency || money.currency}
                    onChange={(e) =>
                      setFormData({ ...formData, currency: e.target.value })
                    }
                    label="Currency"
                  >
                    {[...new Set([formData.currency || money.currency, ...DISPLAY_CURRENCIES])].map((c) => (
                      <MenuItem key={c} value={c}>
                        {c}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  Values
                </Typography>
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <TextField
                  fullWidth
                  label="Current Value"
                  type="number"
                  value={formData.currentValue}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      currentValue: Number(e.target.value),
                    })
                  }
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">{money.symbolOf(formData.currency || money.currency)}</InputAdornment>
                      ),
                    }
                  }}
                />
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <TextField
                  fullWidth
                  label="Total Contributions"
                  type="number"
                  value={formData.totalContributions}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      totalContributions: Number(e.target.value),
                    })
                  }
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">{money.symbolOf(formData.currency || money.currency)}</InputAdornment>
                      ),
                    }
                  }}
                />
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <TextField
                  fullWidth
                  label="Employer Contributions"
                  type="number"
                  value={formData.employerContributions}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      employerContributions: Number(e.target.value),
                    })
                  }
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">{money.symbolOf(formData.currency || money.currency)}</InputAdornment>
                      ),
                    }
                  }}
                />
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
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
                        <InputAdornment position="start">{money.symbolOf(formData.currency || money.currency)}</InputAdornment>
                      ),
                    }
                  }}
                />
              </Grid>

              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  Projections (Optional)
                </Typography>
              </Grid>
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Projected Value at Retirement"
                  type="number"
                  value={formData.projectedValue}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      projectedValue: Number(e.target.value),
                    })
                  }
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">{money.symbolOf(formData.currency || money.currency)}</InputAdornment>
                      ),
                    }
                  }}
                />
              </Grid>
              <Grid size={6}>
                <TextField
                  fullWidth
                  label="Projected Monthly Payout"
                  type="number"
                  value={formData.projectedMonthlyPayout}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      projectedMonthlyPayout: Number(e.target.value),
                    })
                  }
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">{money.symbolOf(formData.currency || money.currency)}</InputAdornment>
                      ),
                    }
                  }}
                />
              </Grid>

              <Grid size={12}>
                <Typography
                  variant="subtitle2"
                  sx={{ color: themeColors.primary, mb: 2 }}
                >
                  Dates & Status
                </Typography>
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <TextField
                  fullWidth
                  label="Start Date"
                  type="date"
                  value={formData.startDate}
                  onChange={(e) =>
                    setFormData({ ...formData, startDate: e.target.value })
                  }
                  slotProps={{
                    inputLabel: { shrink: true }
                  }}
                />
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <TextField
                  fullWidth
                  label="Payout Start Age"
                  type="number"
                  value={formData.payoutStartAge}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      payoutStartAge: Number(e.target.value),
                    })
                  }
                />
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value })
                    }
                    label="Status"
                  >
                    {pensionStatuses.map((status) => (
                      <MenuItem key={status.value} value={status.value}>
                        {status.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid
                size={{
                  xs: 6,
                  md: 3
                }}>
                <FormControl fullWidth>
                  <InputLabel>Country</InputLabel>
                  <Select
                    value={formData.country}
                    onChange={(e) =>
                      setFormData({ ...formData, country: e.target.value })
                    }
                    label="Country"
                  >
                    <MenuItem value="OTHER">Other</MenuItem>
                    <MenuItem value="DE">Germany</MenuItem>
                    <MenuItem value="GB">United Kingdom</MenuItem>
                    <MenuItem value="AT">Austria</MenuItem>
                    <MenuItem value="CH">Switzerland</MenuItem>
                    <MenuItem value="NL">Netherlands</MenuItem>
                  </Select>
                </FormControl>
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

      <ConfirmDelete
        open={deleteTarget !== null}
        title="Delete this pension?"
        text={`"${deleteTarget?.name ?? ""}" will be removed. This cannot be undone.`}
        busy={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
      </Box>
    </AppLayout>
  );
}
