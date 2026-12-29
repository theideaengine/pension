// =============================================================================
// PENSION - Cash Flow Page (C3 Design System)
// =============================================================================
// Cash flow projections and tracking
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  Chip,
  IconButton,
  Switch,
  FormControlLabel,
} from "@mui/material";
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  ArrowUpward as IncomeIcon,
  ArrowDownward as ExpenseIcon,
  SwapHoriz as TransferIcon,
} from "@mui/icons-material";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { tokens } from "@/theme/tokens";
import { ConfirmDelete, PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES, otherCurrencyNote } from "@/lib/display-currency";

interface CashFlowItem {
  id: string;
  name: string;
  description: string | null;
  type: string;
  amount: number;
  currency: string;
  date: string;
  month: number;
  year: number;
  isRecurring: boolean;
  frequency: string | null;
  category: string | null;
  source: string | null;
  destination: string | null;
  certainty: string;
  runningBalance: number | null;
  isProjected?: boolean;
  /** On the first repeat of an entry that is older than the list: the stored entry behind it. */
  sourceId?: string;
  anchorDate?: string;
  anchorCertainty?: string;
}

interface MonthlyData {
  month: string;
  income: number;
  expense: number;
  net: number;
}

const TYPE_COLORS: Record<string, string> = {
  INCOME: themeColors.success,
  EXPENSE: themeColors.error,
  TRANSFER: themeColors.accent,
};

const TYPE_ICONS: Record<string, React.ReactElement> = {
  INCOME: <IncomeIcon />,
  EXPENSE: <ExpenseIcon />,
  TRANSFER: <TransferIcon />,
};

const CERTAINTY_COLORS: Record<string, { bg: string; color: string }> = {
  CONFIRMED: { bg: tokens.color.positiveSoft, color: themeColors.success },
  EXPECTED: { bg: tokens.color.line, color: themeColors.accent },
  ESTIMATED: { bg: tokens.color.warningSoft, color: themeColors.warning },
  POTENTIAL: { bg: tokens.color.line, color: themeColors.textMuted },
};

const emptyForm = () => ({
  name: "",
  description: "",
  type: "EXPENSE",
  amount: "",
  currency: "",
  date: new Date().toISOString().split("T")[0],
  isRecurring: false,
  frequency: "",
  category: "",
  source: "",
  destination: "",
  certainty: "CONFIRMED",
});

export default function CashFlowPage() {
  const router = useRouter();
  const money = useMoney();
  const notice = useNotice();
  const [items, setItems] = useState<CashFlowItem[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [otherCurrencies, setOtherCurrencies] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [showProjections, setShowProjections] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CashFlowItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    fetchCashFlow();
  }, [showProjections]);

  const fetchCashFlow = async () => {
    try {
      const params = new URLSearchParams();
      params.set("projection", showProjections.toString());

      const data = await requestJson<{ items: CashFlowItem[]; monthlyData: MonthlyData[]; otherCurrencies?: Record<string, number> }>(
        `/api/cash-flow?${params}`,
        undefined,
        "Could not load the cash flow",
      );
      setItems(data.items);
      setMonthlyData(data.monthlyData);
      setOtherCurrencies(data.otherCurrencies ?? {});
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.push("/login");
        return;
      }
      notice.fail(error, "Could not load the cash flow. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setFormData({ ...emptyForm(), currency: money.currency });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (item: CashFlowItem) => {
    setEditingId(item.sourceId ?? item.id);
    setFormData({
      name: item.name,
      description: item.description ?? "",
      type: item.type,
      amount: String(Number(item.amount)),
      currency: item.currency,
      date: (item.anchorDate ?? item.date).slice(0, 10),
      isRecurring: item.isRecurring,
      frequency: item.frequency ?? "",
      category: item.category ?? "",
      source: item.source ?? "",
      destination: item.destination ?? "",
      certainty: item.anchorCertainty ?? item.certainty,
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
    setFormError(null);
  };

  const handleSaveItem = async () => {
    setFormError(null);
    setSaving(true);
    try {
      await requestJson(
        "/api/cash-flow",
        jsonInit(editingId ? "PUT" : "POST", {
          ...(editingId ? { id: editingId } : {}),
          name: formData.name,
          description: formData.description || undefined,
          type: formData.type,
          amount: parseFloat(formData.amount),
          currency: formData.currency || money.currency,
          date: formData.date,
          isRecurring: formData.isRecurring,
          frequency: formData.isRecurring && formData.frequency ? formData.frequency : undefined,
          category: formData.category || undefined,
          source: formData.source || undefined,
          destination: formData.destination || undefined,
          certainty: formData.certainty,
        }),
        editingId ? "The entry was not saved" : "The entry was not added",
      );
      setDialogOpen(false);
      await fetchCashFlow();
    } catch (error) {
      setFormError(messageOf(error, "The entry was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await requestJson(`/api/cash-flow?id=${encodeURIComponent(deleteTarget.sourceId ?? deleteTarget.id)}`, jsonInit("DELETE"), "The entry was not deleted");
      setDeleteTarget(null);
      await fetchCashFlow();
    } catch (error) {
      setDeleteError(messageOf(error, "The entry was not deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (value: number, currency: string = money.currency) => money.format(value, currency, 2);

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  // Calculate totals (Prisma Decimal fields may arrive as strings — coerce to Number)
  const counted = items.filter((i) => i.currency === money.currency);
  const totalIncome = counted
    .filter((i) => i.type === "INCOME")
    .reduce((sum, i) => sum + Number(i.amount), 0);
  const totalExpense = counted
    .filter((i) => i.type === "EXPENSE")
    .reduce((sum, i) => sum + Number(i.amount), 0);
  const netFlow = totalIncome - totalExpense;
  const currentBalance = counted.length > 0 ? Number(counted[counted.length - 1].runningBalance) : 0;

  if (loading) {
    return (
      <AppLayout>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "60vh",
          }}
        >
          <CircularProgress sx={{ color: themeColors.primary }} />
        </Box>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <Box sx={{ py: 4 }}>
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
                Cash Flow
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                Track income, expenses, and projections
              </Typography>
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={showProjections}
                    onChange={(e) => setShowProjections(e.target.checked)}
                    sx={{
                      "& .MuiSwitch-switchBase.Mui-checked": {
                        color: themeColors.primary,
                      },
                      "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track":
                        {
                          backgroundColor: themeColors.primary,
                        },
                    }}
                  />
                }
                label="Show Projections"
                sx={{ color: themeColors.textSecondary }}
              />
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setDialogOpen(true)}
                sx={{ background: themeColors.primary }}
              >
                Add Entry
              </Button>
            </Box>
          </Box>

          {otherCurrencyNote(otherCurrencies) && (
            <Alert severity="info" sx={{ mb: 3 }}>
              {otherCurrencyNote(otherCurrencies)} The totals below add up entries in {money.currency} only.
            </Alert>
          )}

          {/* Summary Cards */}
          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid
              size={{
                xs: 12,
                sm: 6,
                md: 3
              }}>
              <Card
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${tokens.color.positive}`,
                  borderRadius: tokens.radius.large,
                }}
              >
                <CardContent>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      mb: 1,
                    }}
                  >
                    <IncomeIcon sx={{ color: themeColors.success }} />
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Total Income
                    </Typography>
                  </Box>
                  <Typography
                    variant="h5"
                    sx={{ color: themeColors.success, fontWeight: 600 }}
                  >
                    {formatCurrency(totalIncome)}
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
              <Card
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${tokens.color.negative}`,
                  borderRadius: tokens.radius.large,
                }}
              >
                <CardContent>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      mb: 1,
                    }}
                  >
                    <ExpenseIcon sx={{ color: themeColors.error }} />
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Total Expenses
                    </Typography>
                  </Box>
                  <Typography
                    variant="h5"
                    sx={{ color: themeColors.error, fontWeight: 600 }}
                  >
                    {formatCurrency(totalExpense)}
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
              <Card
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${netFlow >= 0 ? tokens.color.lineStrong : tokens.color.negativeSoft}`,
                  borderRadius: tokens.radius.large,
                }}
              >
                <CardContent>
                  <Typography
                    variant="body2"
                    sx={{ color: themeColors.textMuted }}
                  >
                    Net Cash Flow
                  </Typography>
                  <Typography
                    variant="h5"
                    sx={{
                      color:
                        netFlow >= 0 ? themeColors.primary : themeColors.error,
                      fontWeight: 600,
                    }}
                  >
                    {netFlow >= 0 ? "+" : ""}
                    {formatCurrency(netFlow)}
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
                    Projected Balance
                  </Typography>
                  <Typography
                    variant="h5"
                    sx={{
                      color:
                        currentBalance >= 0
                          ? themeColors.accent
                          : themeColors.error,
                      fontWeight: 600,
                    }}
                  >
                    {formatCurrency(currentBalance)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Chart */}
          <Box
            sx={{
              background: tokens.color.surface,
              border: `1px solid ${tokens.color.line}`,
              borderRadius: tokens.radius.large,
              p: 3,
              mb: 4,
            }}
          >
            <Typography
              variant="h6"
              sx={{ color: themeColors.textPrimary, mb: 3 }}
            >
              Monthly Cash Flow
            </Typography>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={monthlyData}>
                <defs>
                  <linearGradient
                    id="incomeGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={themeColors.success}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor={themeColors.success}
                      stopOpacity={0}
                    />
                  </linearGradient>
                  <linearGradient
                    id="expenseGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="5%"
                      stopColor={themeColors.error}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor={themeColors.error}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={tokens.color.line}
                />
                <XAxis
                  dataKey="month"
                  stroke={themeColors.textMuted}
                  tick={{ fill: themeColors.textMuted, fontSize: 12 }}
                />
                <YAxis
                  stroke={themeColors.textMuted}
                  tick={{ fill: themeColors.textMuted, fontSize: 12 }}
                  tickFormatter={(value) => `${money.symbol}${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    background: themeColors.surfaceRaised,
                    border: `1px solid ${themeColors.accent}`,
                    borderRadius: tokens.radius.small,
                  }}
                  labelStyle={{ color: themeColors.textPrimary }}
                  formatter={(value: number) => formatCurrency(value)}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke={themeColors.success}
                  fill="url(#incomeGradient)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Expenses"
                  stroke={themeColors.error}
                  fill="url(#expenseGradient)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Box>

          {/* Transactions Table */}
          <Box
            sx={{
              background: tokens.color.surface,
              border: `1px solid ${tokens.color.line}`,
              borderRadius: tokens.radius.large,
              overflow: "hidden",
            }}
          >
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ color: themeColors.textMuted }}>
                      Date
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textMuted }}>
                      Name
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textMuted }}>
                      Type
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Amount
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textMuted }}>
                      Certainty
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Balance
                    </TableCell>
                    <TableCell align="right" sx={{ color: themeColors.textMuted }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        sx={{
                          textAlign: "center",
                          py: 6,
                          color: themeColors.textMuted,
                        }}
                      >
                        No entries yet. Add one with the button above.
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((item) => (
                      <TableRow
                        key={item.id}
                        sx={{
                          opacity: item.isProjected ? 0.7 : 1,
                          "&:hover": {
                            background: tokens.color.primarySoft,
                          },
                        }}
                      >
                        <TableCell sx={{ color: themeColors.textSecondary }}>
                          {formatDate(item.date)}
                          {item.isProjected && (
                            <Chip
                              label="Projected"
                              size="small"
                              sx={{
                                ml: 1,
                                fontSize: "0.6rem",
                                height: 16,
                                background: tokens.color.primarySoft,
                                color: themeColors.secondary,
                              }}
                            />
                          )}
                        </TableCell>
                        <TableCell sx={{ color: themeColors.textPrimary }}>
                          {item.name}
                          {item.isRecurring && (
                            <Chip
                              label="Recurring"
                              size="small"
                              sx={{
                                ml: 1,
                                fontSize: "0.6rem",
                                height: 16,
                                background: tokens.color.line,
                                color: themeColors.accent,
                              }}
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            icon={TYPE_ICONS[item.type]}
                            label={item.type}
                            size="small"
                            sx={{
                              background: `${TYPE_COLORS[item.type]}20`,
                              color: TYPE_COLORS[item.type],
                              "& .MuiChip-icon": {
                                color: "inherit",
                              },
                            }}
                          />
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            color: TYPE_COLORS[item.type],
                            fontWeight: 500,
                          }}
                        >
                          {item.type === "INCOME" ? "+" : "-"}
                          {formatCurrency(item.amount, item.currency)}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={item.certainty}
                            size="small"
                            sx={{
                              fontSize: "0.65rem",
                              background: CERTAINTY_COLORS[item.certainty].bg,
                              color: CERTAINTY_COLORS[item.certainty].color,
                            }}
                          />
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            color:
                              item.runningBalance !== null && item.runningBalance < 0
                                ? themeColors.error
                                : themeColors.textPrimary,
                            fontWeight: 500,
                          }}
                        >
                          {item.runningBalance === null ? "—" : formatCurrency(item.runningBalance)}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          {(!item.isProjected || item.sourceId) && (
                            <>
                              <IconButton size="small" aria-label={`Edit ${item.name}`} onClick={() => openEdit(item)} sx={{ color: themeColors.textMuted }}>
                                <EditIcon fontSize="small" />
                              </IconButton>
                              <IconButton
                                size="small"
                                aria-label={`Delete ${item.name}`}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(item);
                                }}
                                sx={{ color: themeColors.textMuted }}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>

          {/* Add Cash Flow Item Dialog */}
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
              {editingId ? "Edit Cash Flow Entry" : "Add Cash Flow Entry"}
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
                  label="Name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  fullWidth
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
                      <MenuItem value="INCOME">Income</MenuItem>
                      <MenuItem value="EXPENSE">Expense</MenuItem>
                      <MenuItem value="TRANSFER">Transfer</MenuItem>
                    </Select>
                  </FormControl>

                  <TextField
                    label="Amount"
                    type="number"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({ ...formData, amount: e.target.value })
                    }
                    fullWidth
                    slotProps={{
                      input: { startAdornment: money.symbolOf(formData.currency || money.currency) }
                    }}
                  />

                  <FormControl sx={{ minWidth: 110 }}>
                    <InputLabel>Currency</InputLabel>
                    <Select
                      value={formData.currency || money.currency}
                      onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                      label="Currency"
                    >
                      {[...new Set([formData.currency || money.currency, ...DISPLAY_CURRENCIES])].map((c) => (
                        <MenuItem key={c} value={c}>
                          {c}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Box>

                <Box sx={{ display: "flex", gap: 2 }}>
                  <TextField
                    label="Date"
                    type="date"
                    value={formData.date}
                    onChange={(e) =>
                      setFormData({ ...formData, date: e.target.value })
                    }
                    fullWidth
                    slotProps={{
                      inputLabel: { shrink: true }
                    }}
                  />

                  <FormControl fullWidth>
                    <InputLabel>Certainty</InputLabel>
                    <Select
                      value={formData.certainty}
                      onChange={(e) =>
                        setFormData({ ...formData, certainty: e.target.value })
                      }
                      label="Certainty"
                    >
                      <MenuItem value="CONFIRMED">Confirmed</MenuItem>
                      <MenuItem value="EXPECTED">Expected</MenuItem>
                      <MenuItem value="ESTIMATED">Estimated</MenuItem>
                      <MenuItem value="POTENTIAL">Potential</MenuItem>
                    </Select>
                  </FormControl>
                </Box>

                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.isRecurring}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          isRecurring: e.target.checked,
                        })
                      }
                    />
                  }
                  label="Recurring"
                />

                {formData.isRecurring && (
                  <FormControl fullWidth>
                    <InputLabel>Frequency</InputLabel>
                    <Select
                      value={formData.frequency}
                      onChange={(e) =>
                        setFormData({ ...formData, frequency: e.target.value })
                      }
                      label="Frequency"
                    >
                      <MenuItem value="DAILY">Daily</MenuItem>
                      <MenuItem value="WEEKLY">Weekly</MenuItem>
                      <MenuItem value="BIWEEKLY">Biweekly</MenuItem>
                      <MenuItem value="MONTHLY">Monthly</MenuItem>
                      <MenuItem value="QUARTERLY">Quarterly</MenuItem>
                      <MenuItem value="YEARLY">Yearly</MenuItem>
                    </Select>
                  </FormControl>
                )}

                <TextField
                  label="Category (optional)"
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value })
                  }
                  fullWidth
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button onClick={closeDialog} disabled={saving}>Cancel</Button>
              <Button
                variant="contained"
                onClick={handleSaveItem}
                disabled={saving || !formData.name || !formData.amount}
                sx={{ background: themeColors.primary }}
              >
                {saving ? "Saving..." : editingId ? "Save Entry" : "Add Entry"}
              </Button>
            </DialogActions>
          </Dialog>

          <ConfirmDelete
            open={deleteTarget !== null}
            title="Delete this entry?"
            text={`"${deleteTarget?.name ?? ""}" will be removed${deleteTarget?.isRecurring ? ", together with its projected repeats" : ""}. This cannot be undone.`}
            busy={deleting}
            error={deleteError}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={handleDelete}
          />
        </Container>
      </Box>
    </AppLayout>
  );
}
