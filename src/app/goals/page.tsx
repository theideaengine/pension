// =============================================================================
// PENSION - Goals Page (C3 Design System)
// =============================================================================
// Financial goals with progress tracking and milestones
// =============================================================================

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Container,
  Typography,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  IconButton,
} from "@mui/material";
import {
  Add as AddIcon,
  Flag as FlagIcon,
  TrendingUp as TrendingUpIcon,
  Home as HomeIcon,
  School as SchoolIcon,
  DirectionsCar as CarIcon,
  BeachAccess as VacationIcon,
  Savings as SavingsIcon,
  CreditCard as DebtIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
} from "@mui/icons-material";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { tokens } from "@/theme/tokens";
import { ConfirmDelete, PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES, otherCurrencyNote } from "@/lib/display-currency";

interface Goal {
  id: string;
  name: string;
  description: string | null;
  type: string;
  priority: string;
  targetAmount: number;
  currentAmount: number;
  currency: string;
  startDate: string;
  targetDate: string;
  progressPercent: number;
  monthlyContribution: number | null;
  projectedCompletion: string | null;
  status: string;
  color: string | null;
  icon: string | null;
  linkedAccount: { id: string; name: string; type: string } | null;
  milestones: Array<{
    id: string;
    name: string;
    targetAmount: number;
    targetDate: string;
    isCompleted: boolean;
  }>;
}

interface GoalSummary {
  currency: string;
  otherCurrenciesTarget: Record<string, number>;
  otherCurrenciesCurrent: Record<string, number>;
  totalGoals: number;
  activeGoals: number;
  completedGoals: number;
  totalTarget: number;
  totalCurrent: number;
  overallProgress: number;
}

const GOAL_ICONS: Record<string, React.ReactNode> = {
  RETIREMENT: <SavingsIcon />,
  EMERGENCY_FUND: <SavingsIcon />,
  HOME_PURCHASE: <HomeIcon />,
  EDUCATION: <SchoolIcon />,
  VACATION: <VacationIcon />,
  CAR: <CarIcon />,
  DEBT_PAYOFF: <DebtIcon />,
  INVESTMENT: <TrendingUpIcon />,
  CUSTOM: <FlagIcon />,
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: themeColors.textMuted,
  MEDIUM: themeColors.accent,
  HIGH: themeColors.warning,
  CRITICAL: themeColors.error,
};

const emptyForm = {
  name: "",
  description: "",
  type: "CUSTOM",
  priority: "MEDIUM",
  status: "ACTIVE",
  currency: "",
  targetAmount: "",
  currentAmount: "",
  targetDate: "",
  monthlyContribution: "",
};

export default function GoalsPage() {
  const router = useRouter();
  const money = useMoney();
  const notice = useNotice();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [summary, setSummary] = useState<GoalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    fetchGoals();
  }, []);

  const fetchGoals = async () => {
    try {
      const data = await requestJson<{ data: { goals: Goal[]; summary: GoalSummary } }>("/api/goals", undefined, "Could not load the goals");
      setGoals(data.data.goals);
      setSummary(data.data.summary);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.push("/login");
        return;
      }
      notice.fail(error, "Could not load the goals. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setFormData({ ...emptyForm, currency: money.currency });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditingId(goal.id);
    setFormData({
      name: goal.name,
      description: goal.description ?? "",
      type: goal.type,
      priority: goal.priority,
      status: goal.status,
      currency: goal.currency,
      targetAmount: String(Number(goal.targetAmount)),
      currentAmount: String(Number(goal.currentAmount)),
      targetDate: goal.targetDate.slice(0, 10),
      monthlyContribution: goal.monthlyContribution === null ? "" : String(Number(goal.monthlyContribution)),
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
    setFormError(null);
  };

  const handleSaveGoal = async () => {
    setFormError(null);
    setSaving(true);
    const payload = {
      name: formData.name,
      description: formData.description,
      type: formData.type,
      priority: formData.priority,
      currency: formData.currency || money.currency,
      targetAmount: parseFloat(formData.targetAmount),
      currentAmount: parseFloat(formData.currentAmount) || 0,
      targetDate: formData.targetDate ? `${formData.targetDate}T00:00:00.000Z` : undefined,
      monthlyContribution: formData.monthlyContribution ? parseFloat(formData.monthlyContribution) : null,
      ...(editingId ? { status: formData.status } : {}),
    };
    try {
      await requestJson(
        editingId ? `/api/goals/${editingId}` : "/api/goals",
        jsonInit(editingId ? "PUT" : "POST", payload),
        editingId ? "The goal was not saved" : "The goal was not created",
      );
      setDialogOpen(false);
      await fetchGoals();
    } catch (error) {
      setFormError(messageOf(error, "The goal was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGoal = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await requestJson(`/api/goals/${deleteTarget.id}`, jsonInit("DELETE"), "The goal was not deleted");
      setDeleteTarget(null);
      await fetchGoals();
    } catch (error) {
      setDeleteError(messageOf(error, "The goal was not deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (value: number, currency: string = money.currency) => money.format(value, currency, 2);

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-GB", {
      year: "numeric",
      month: "short",
    });

  const getDaysRemaining = (targetDate: string) => {
    const target = new Date(targetDate);
    const now = new Date();
    const diff = target.getTime() - now.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };

  if (loading) {
    return (
      <AppLayout>
        <Box
          sx={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CircularProgress sx={{ color: themeColors.primary }} />
        </Box>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <Box sx={{ py: 4, px: { xs: 2, md: 4 } }}>
        <Container maxWidth={false} disableGutters>
          <PageNotice message={notice.message} onClose={notice.clear} />

          {/* Header */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 4,
              flexWrap: "wrap",
              gap: 2,
            }}
          >
            <Box>
              <Typography
                variant="h4"
                sx={{
                  fontWeight: 600,
                  color: "text.primary",
                }}
              >
                Financial Goals
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                {summary?.activeGoals || 0} active {summary?.activeGoals === 1 ? "goal" : "goals"}
              </Typography>
            </Box>

            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={openCreate}
              sx={{ background: themeColors.primary }}
            >
              New Goal
            </Button>
          </Box>

          {/* Summary Cards */}
          {summary && (
            <Grid container spacing={3} sx={{ mb: 4 }}>
              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <Card
                  sx={{
                    background: tokens.color.surface,
                    border: `1px solid ${tokens.color.line}`,
                    borderRadius: tokens.radius.large,
                  }}
                >
                  <CardContent>
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Overall Progress
                    </Typography>
                    <Typography
                      variant="h3"
                      sx={{
                        color: themeColors.primary,
                        fontWeight: 600,
                        my: 1,
                      }}
                    >
                      {summary.overallProgress.toFixed(1)}%
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(summary.overallProgress, 100)}
                      sx={{
                        height: 8,
                        borderRadius: 4,
                        background: tokens.color.surfaceRaised,
                        "& .MuiLinearProgress-bar": {
                          background: themeColors.primary,
                          borderRadius: 4,
                        },
                      }}
                    />
                  </CardContent>
                </Card>
              </Grid>

              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <Card
                  sx={{
                    background: tokens.color.surface,
                    border: `1px solid ${tokens.color.line}`,
                    borderRadius: tokens.radius.large,
                  }}
                >
                  <CardContent>
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Total Saved
                    </Typography>
                    <Typography
                      variant="h3"
                      sx={{
                        color: themeColors.success,
                        fontWeight: 600,
                        my: 1,
                      }}
                    >
                      {formatCurrency(summary.totalCurrent, summary.currency)}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      of {formatCurrency(summary.totalTarget, summary.currency)} target
                    </Typography>
                    {otherCurrencyNote(summary.otherCurrenciesTarget) && (
                      <Typography variant="caption" sx={{ color: themeColors.textMuted, display: "block", mt: 1 }}>
                        {otherCurrencyNote(summary.otherCurrenciesTarget)}
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </Grid>

              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <Card
                  sx={{
                    background: tokens.color.surface,
                    border: `1px solid ${tokens.color.line}`,
                    borderRadius: tokens.radius.large,
                  }}
                >
                  <CardContent>
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Goals Status
                    </Typography>
                    <Box sx={{ display: "flex", gap: 2, mt: 1 }}>
                      <Box>
                        <Typography
                          variant="h4"
                          sx={{
                            color: themeColors.accent,
                            fontWeight: 600,
                          }}
                        >
                          {summary.activeGoals}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Active
                        </Typography>
                      </Box>
                      <Box>
                        <Typography
                          variant="h4"
                          sx={{ color: themeColors.success, fontWeight: 600 }}
                        >
                          {summary.completedGoals}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textMuted }}
                        >
                          Completed
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}

          {/* Goals Grid */}
          <Grid container spacing={3}>
            {goals.length === 0 ? (
              <Grid size={12}>
                <Box
                  sx={{
                    textAlign: "center",
                    py: 8,
                    color: themeColors.textMuted,
                  }}
                >
                  <FlagIcon sx={{ fontSize: 48, mb: 2, opacity: 0.5 }} />
                  <Typography variant="h6">No goals yet</Typography>
                  <Typography variant="body2">
                    Add a goal with the button above.
                  </Typography>
                </Box>
              </Grid>
            ) : (
              goals.map((goal) => {
                const daysRemaining = getDaysRemaining(goal.targetDate);
                const isOverdue = daysRemaining < 0;
                const progress = Math.min(goal.progressPercent, 100);

                return (
                  <Grid
                    key={goal.id}
                    size={{
                      xs: 12,
                      md: 6,
                      lg: 4
                    }}>
                    <Card
                      sx={{
                        background: tokens.color.surface,
                        border: `1px solid ${tokens.color.line}`,
                        borderRadius: tokens.radius.large,
                        transition: "background-color 0.2s, border-color 0.2s",
                        "&:hover": {
                          borderColor: themeColors.primary,
                          transform: "translateY(-4px)",
                        },
                      }}
                    >
                      <CardContent>
                        {/* Header */}
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            mb: 2,
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1.5,
                            }}
                          >
                            <Box
                              sx={{
                                width: 40,
                                height: 40,
                                borderRadius: tokens.radius.medium,
                                background:
                                  goal.color || tokens.color.primarySoft,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: themeColors.primary,
                              }}
                            >
                              {GOAL_ICONS[goal.type] || <FlagIcon />}
                            </Box>
                            <Box>
                              <Typography
                                sx={{
                                  fontWeight: 600,
                                  color: themeColors.textPrimary,
                                }}
                              >
                                {goal.name}
                              </Typography>
                              <Box sx={{ display: "flex", gap: 1 }}>
                                <Chip
                                  label={goal.type.replace("_", " ")}
                                  size="small"
                                  sx={{
                                    fontSize: "0.65rem",
                                    height: 18,
                                    background: tokens.color.primarySoft,
                                    color: themeColors.secondary,
                                  }}
                                />
                                <Chip
                                  label={goal.priority}
                                  size="small"
                                  sx={{
                                    fontSize: "0.65rem",
                                    height: 18,
                                    background: `${PRIORITY_COLORS[goal.priority]}20`,
                                    color: PRIORITY_COLORS[goal.priority],
                                  }}
                                />
                              </Box>
                            </Box>
                          </Box>
                          <Box sx={{ display: "flex", flexShrink: 0 }}>
                            <IconButton
                              size="small"
                              aria-label={`Edit ${goal.name}`}
                              onClick={() => openEdit(goal)}
                              sx={{ color: themeColors.textMuted }}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              aria-label={`Delete ${goal.name}`}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(goal);
                              }}
                              sx={{ color: themeColors.textMuted }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        </Box>

                        {/* Progress */}
                        <Box sx={{ mb: 2 }}>
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "space-between",
                              mb: 0.5,
                            }}
                          >
                            <Typography
                              variant="body2"
                              sx={{ color: themeColors.textSecondary }}
                            >
                              {formatCurrency(goal.currentAmount, goal.currency)}
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{ color: themeColors.textMuted }}
                            >
                              {formatCurrency(goal.targetAmount, goal.currency)}
                            </Typography>
                          </Box>
                          <LinearProgress
                            variant="determinate"
                            value={progress}
                            sx={{
                              height: 8,
                              borderRadius: 4,
                              background: tokens.color.surfaceRaised,
                              "& .MuiLinearProgress-bar": {
                                background:
                                  goal.status === "COMPLETED"
                                    ? themeColors.success
                                    : themeColors.primary,
                                borderRadius: 4,
                              },
                            }}
                          />
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "space-between",
                              mt: 0.5,
                            }}
                          >
                            <Typography
                              variant="caption"
                              sx={{
                                color:
                                  goal.status === "COMPLETED"
                                    ? themeColors.success
                                    : themeColors.primary,
                                fontWeight: 600,
                              }}
                            >
                              {progress.toFixed(1)}%
                            </Typography>
                            <Typography
                              variant="caption"
                              sx={{
                                color: isOverdue
                                  ? themeColors.error
                                  : themeColors.textMuted,
                              }}
                            >
                              {isOverdue
                                ? `${Math.abs(daysRemaining)} days overdue`
                                : `${daysRemaining} days left`}
                            </Typography>
                          </Box>
                        </Box>

                        {/* Footer */}
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            pt: 2,
                            borderTop: `1px solid ${tokens.color.line}`,
                          }}
                        >
                          <Box>
                            <Typography
                              variant="caption"
                              sx={{ color: themeColors.textMuted }}
                            >
                              Target Date
                            </Typography>
                            <Typography
                              variant="body2"
                              sx={{ color: themeColors.textSecondary }}
                            >
                              {formatDate(goal.targetDate)}
                            </Typography>
                          </Box>
                          {goal.monthlyContribution && (
                            <Box sx={{ textAlign: "right" }}>
                              <Typography
                                variant="caption"
                                sx={{ color: themeColors.textMuted }}
                              >
                                Monthly
                              </Typography>
                              <Typography
                                variant="body2"
                                sx={{ color: themeColors.success }}
                              >
                                {formatCurrency(goal.monthlyContribution, goal.currency)}
                              </Typography>
                            </Box>
                          )}
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })
            )}
          </Grid>

          {/* Create Goal Dialog */}
          <Dialog
            open={dialogOpen}
            onClose={closeDialog}
            maxWidth="sm"
            fullWidth
            slotProps={{
              paper: {
                sx: {
                  background: themeColors.surfaceRaised,
                  border: `1px solid ${tokens.color.line}`,
                },
              }
            }}
          >
            <DialogTitle sx={{ color: themeColors.textPrimary }}>
              {editingId ? "Edit Goal" : "Create New Goal"}
            </DialogTitle>
            <DialogContent>
              <Box
                sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}
              >
                {formError && (
                  <Alert severity="error" role="alert">
                    {formError}
                  </Alert>
                )}

                <TextField
                  label="Goal Name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  fullWidth
                />

                <TextField
                  label="Description"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  fullWidth
                  multiline
                  rows={2}
                />

                <Box sx={{ display: "flex", gap: 2 }}>
                  <FormControl fullWidth>
                    <InputLabel>Type</InputLabel>
                    <Select
                      value={formData.type}
                      onChange={(e) =>
                        setFormData({ ...formData, type: e.target.value })
                      }
                      label="Type"
                    >
                      <MenuItem value="RETIREMENT">Retirement</MenuItem>
                      <MenuItem value="EMERGENCY_FUND">Emergency Fund</MenuItem>
                      <MenuItem value="HOME_PURCHASE">Home Purchase</MenuItem>
                      <MenuItem value="EDUCATION">Education</MenuItem>
                      <MenuItem value="VACATION">Vacation</MenuItem>
                      <MenuItem value="CAR">Car</MenuItem>
                      <MenuItem value="DEBT_PAYOFF">Debt Payoff</MenuItem>
                      <MenuItem value="INVESTMENT">Investment</MenuItem>
                      <MenuItem value="CUSTOM">Custom</MenuItem>
                    </Select>
                  </FormControl>

                  <FormControl fullWidth>
                    <InputLabel>Priority</InputLabel>
                    <Select
                      value={formData.priority}
                      onChange={(e) =>
                        setFormData({ ...formData, priority: e.target.value })
                      }
                      label="Priority"
                    >
                      <MenuItem value="LOW">Low</MenuItem>
                      <MenuItem value="MEDIUM">Medium</MenuItem>
                      <MenuItem value="HIGH">High</MenuItem>
                      <MenuItem value="CRITICAL">Critical</MenuItem>
                    </Select>
                  </FormControl>
                </Box>

                <Box sx={{ display: "flex", gap: 2 }}>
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

                  {editingId && (
                    <FormControl fullWidth>
                      <InputLabel>Status</InputLabel>
                      <Select
                        value={formData.status}
                        onChange={(e) =>
                          setFormData({ ...formData, status: e.target.value })
                        }
                        label="Status"
                      >
                        <MenuItem value="ACTIVE">Active</MenuItem>
                        <MenuItem value="PAUSED">Paused</MenuItem>
                        <MenuItem value="COMPLETED">Completed</MenuItem>
                        <MenuItem value="CANCELLED">Cancelled</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                </Box>

                <Box sx={{ display: "flex", gap: 2 }}>
                  <TextField
                    label="Target Amount"
                    type="number"
                    value={formData.targetAmount}
                    onChange={(e) =>
                      setFormData({ ...formData, targetAmount: e.target.value })
                    }
                    fullWidth
                    slotProps={{
                      input: { startAdornment: money.symbolOf(formData.currency || money.currency) }
                    }}
                  />

                  <TextField
                    label="Current Amount"
                    type="number"
                    value={formData.currentAmount}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        currentAmount: e.target.value,
                      })
                    }
                    fullWidth
                    slotProps={{
                      input: { startAdornment: money.symbolOf(formData.currency || money.currency) }
                    }}
                  />
                </Box>

                <Box sx={{ display: "flex", gap: 2 }}>
                  <TextField
                    label="Target Date"
                    type="date"
                    value={formData.targetDate}
                    onChange={(e) =>
                      setFormData({ ...formData, targetDate: e.target.value })
                    }
                    fullWidth
                    slotProps={{
                      inputLabel: { shrink: true }
                    }}
                  />

                  <TextField
                    label="Monthly Contribution"
                    type="number"
                    value={formData.monthlyContribution}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        monthlyContribution: e.target.value,
                      })
                    }
                    fullWidth
                    slotProps={{
                      input: { startAdornment: money.symbolOf(formData.currency || money.currency) }
                    }}
                  />
                </Box>
              </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button onClick={closeDialog} disabled={saving}>Cancel</Button>
              <Button
                variant="contained"
                onClick={handleSaveGoal}
                disabled={
                  saving ||
                  !formData.name ||
                  !formData.targetAmount ||
                  !formData.targetDate
                }
                sx={{ background: themeColors.primary }}
              >
                {saving ? "Saving..." : editingId ? "Save Goal" : "Create Goal"}
              </Button>
            </DialogActions>
          </Dialog>

          <ConfirmDelete
            open={deleteTarget !== null}
            title="Delete this goal?"
            text={`"${deleteTarget?.name ?? ""}" and its milestones will be removed. This cannot be undone.`}
            busy={deleting}
            error={deleteError}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={handleDeleteGoal}
          />
        </Container>
      </Box>
    </AppLayout>
  );
}
