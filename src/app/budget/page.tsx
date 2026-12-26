// =============================================================================
// PENSION - Budget Page (C3 Design System)
// =============================================================================
// Monthly budget tracking with categories and items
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  IconButton,
  Tabs,
  Tab,
} from "@mui/material";
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  ArrowUpward as IncomeIcon,
  ArrowDownward as ExpenseIcon,
  Savings as SavingsIcon,
  TrendingUp as InvestIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
} from "@mui/icons-material";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { tokens } from "@/theme/tokens";
import { ConfirmDelete, PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES, otherCurrencyNote } from "@/lib/display-currency";

interface Category {
  id: string;
  name: string;
  type: string;
  color: string | null;
  icon: string | null;
  monthlyLimit: number | null;
  items?: BudgetItem[];
}

interface BudgetItem {
  id: string;
  name: string;
  description: string | null;
  amount: number;
  currency: string;
  isRecurring: boolean;
  frequency: string | null;
  month: number;
  year: number;
  isActual: boolean;
  category: Category;
}

interface BudgetSummary {
  income: { planned: number; actual: number };
  expense: { planned: number; actual: number };
  savings: { planned: number; actual: number };
  investment: { planned: number; actual: number };
}

const emptyItemForm = {
  categoryId: "",
  name: "",
  amount: "",
  currency: "",
  isActual: true,
  isRecurring: false,
  frequency: "",
};

const emptyCategoryForm = {
  name: "",
  type: "EXPENSE",
  monthlyLimit: "",
};

const TYPE_ICONS: Record<string, React.ReactElement> = {
  INCOME: <IncomeIcon />,
  EXPENSE: <ExpenseIcon />,
  SAVINGS: <SavingsIcon />,
  INVESTMENT: <InvestIcon />,
};

const TYPE_COLORS: Record<string, string> = {
  INCOME: themeColors.success,
  EXPENSE: themeColors.error,
  SAVINGS: themeColors.accent,
  INVESTMENT: themeColors.secondary,
};

export default function BudgetPage() {
  const router = useRouter();
  const money = useMoney();
  const notice = useNotice();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<BudgetItem[]>([]);
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [otherCurrencies, setOtherCurrencies] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [activeTab, setActiveTab] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyItemForm);
  const [categoryFormData, setCategoryFormData] = useState(emptyCategoryForm);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: "item" | "category"; id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [currentMonth, currentYear]);

  const fetchData = async () => {
    try {
      const [categoriesData, itemsData] = await Promise.all([
        requestJson<{ categories: Category[] }>("/api/budget/categories", undefined, "Could not load the budget categories"),
        requestJson<{ items: BudgetItem[]; summary: BudgetSummary; otherCurrencies?: Record<string, number> }>(
          `/api/budget/items?month=${currentMonth}&year=${currentYear}`,
          undefined,
          "Could not load the budget entries",
        ),
      ]);

      setCategories(categoriesData.categories);
      setItems(itemsData.items);
      setSummary(itemsData.summary);
      setOtherCurrencies(itemsData.otherCurrencies ?? {});
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.push("/login");
        return;
      }
      notice.fail(error, "Could not load the budget. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const openCreateItem = () => {
    setEditingItemId(null);
    setFormData({ ...emptyItemForm, currency: money.currency });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditItem = (item: BudgetItem) => {
    setEditingItemId(item.id);
    setFormData({
      categoryId: item.category?.id ?? "",
      name: item.name,
      amount: String(Number(item.amount)),
      currency: item.currency,
      isActual: item.isActual,
      isRecurring: item.isRecurring,
      frequency: item.frequency ?? "",
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const openCreateCategory = () => {
    setEditingCategoryId(null);
    setCategoryFormData(emptyCategoryForm);
    setFormError(null);
    setCategoryDialogOpen(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCategoryId(cat.id);
    setCategoryFormData({
      name: cat.name,
      type: cat.type,
      monthlyLimit: cat.monthlyLimit === null ? "" : String(Number(cat.monthlyLimit)),
    });
    setFormError(null);
    setCategoryDialogOpen(true);
  };

  const closeDialogs = () => {
    if (saving) return;
    setDialogOpen(false);
    setCategoryDialogOpen(false);
    setFormError(null);
  };

  const handleSaveItem = async () => {
    setFormError(null);
    setSaving(true);
    try {
      await requestJson(
        "/api/budget/items",
        jsonInit(editingItemId ? "PUT" : "POST", {
          ...(editingItemId ? { id: editingItemId } : {}),
          categoryId: formData.categoryId,
          name: formData.name,
          amount: parseFloat(formData.amount),
          currency: formData.currency || money.currency,
          isActual: formData.isActual,
          isRecurring: formData.isRecurring,
          frequency: formData.frequency || undefined,
          ...(editingItemId ? {} : { month: currentMonth, year: currentYear }),
        }),
        editingItemId ? "The entry was not saved" : "The entry was not added",
      );
      setDialogOpen(false);
      await fetchData();
    } catch (error) {
      setFormError(messageOf(error, "The entry was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCategory = async () => {
    setFormError(null);
    setSaving(true);
    try {
      const limit = categoryFormData.monthlyLimit ? parseFloat(categoryFormData.monthlyLimit) : null;
      await requestJson(
        "/api/budget/categories",
        jsonInit(editingCategoryId ? "PUT" : "POST", {
          ...(editingCategoryId ? { id: editingCategoryId, monthlyLimit: limit } : limit === null ? {} : { monthlyLimit: limit }),
          name: categoryFormData.name,
          type: categoryFormData.type,
        }),
        editingCategoryId ? "The category was not saved" : "The category was not created",
      );
      setCategoryDialogOpen(false);
      await fetchData();
    } catch (error) {
      setFormError(messageOf(error, "The category was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const path = deleteTarget.kind === "item" ? "/api/budget/items" : "/api/budget/categories";
      await requestJson(
        `${path}?id=${encodeURIComponent(deleteTarget.id)}`,
        jsonInit("DELETE"),
        deleteTarget.kind === "item" ? "The entry was not deleted" : "The category was not deleted",
      );
      setDeleteTarget(null);
      await fetchData();
    } catch (error) {
      setDeleteError(messageOf(error, "Nothing was deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (value: number, currency: string = money.currency) => money.format(value, currency, 2);

  const getMonthName = (month: number) =>
    new Date(2024, month - 1).toLocaleString("en-GB", { month: "long" });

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

  // Calculate net
  const netPlanned = summary
    ? summary.income.planned -
      summary.expense.planned -
      summary.savings.planned -
      summary.investment.planned
    : 0;
  const netActual = summary
    ? summary.income.actual -
      summary.expense.actual -
      summary.savings.actual -
      summary.investment.actual
    : 0;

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
                Budget
              </Typography>
              {/* Month Navigator */}
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}
              >
                <IconButton
                  onClick={handlePrevMonth}
                  size="small"
                  sx={{ color: themeColors.textSecondary }}
                >
                  <ChevronLeftIcon />
                </IconButton>
                <Typography
                  sx={{
                    color: themeColors.textSecondary,
                    minWidth: 150,
                    textAlign: "center",
                  }}
                >
                  {getMonthName(currentMonth)} {currentYear}
                </Typography>
                <IconButton
                  onClick={handleNextMonth}
                  size="small"
                  sx={{ color: themeColors.textSecondary }}
                >
                  <ChevronRightIcon />
                </IconButton>
              </Box>
            </Box>

            <Box sx={{ display: "flex", gap: 2 }}>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={openCreateCategory}
              >
                New Category
              </Button>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={openCreateItem}
                sx={{ background: themeColors.primary }}
              >
                Add Entry
              </Button>
            </Box>
          </Box>

          {/* Summary Cards */}
          <Grid container spacing={3} sx={{ mb: 4 }}>
            {/* Income */}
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
                      Income
                    </Typography>
                  </Box>
                  <Typography
                    variant="h5"
                    sx={{ color: themeColors.success, fontWeight: 600 }}
                  >
                    {formatCurrency(summary?.income.actual || 0)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: themeColors.textMuted }}
                  >
                    of {formatCurrency(summary?.income.planned || 0)} planned
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            {/* Expenses */}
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
                      Expenses
                    </Typography>
                  </Box>
                  <Typography
                    variant="h5"
                    sx={{ color: themeColors.error, fontWeight: 600 }}
                  >
                    {formatCurrency(summary?.expense.actual || 0)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: themeColors.textMuted }}
                  >
                    of {formatCurrency(summary?.expense.planned || 0)} planned
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            {/* Savings */}
            <Grid
              size={{
                xs: 12,
                sm: 6,
                md: 3
              }}>
              <Card
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${tokens.color.lineStrong}`,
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
                    <SavingsIcon sx={{ color: themeColors.accent }} />
                    <Typography
                      variant="body2"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Savings
                    </Typography>
                  </Box>
                  <Typography
                    variant="h5"
                    sx={{ color: themeColors.accent, fontWeight: 600 }}
                  >
                    {formatCurrency(summary?.savings.actual || 0)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: themeColors.textMuted }}
                  >
                    of {formatCurrency(summary?.savings.planned || 0)} planned
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            {/* Net */}
            <Grid
              size={{
                xs: 12,
                sm: 6,
                md: 3
              }}>
              <Card
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${netActual >= 0 ? tokens.color.lineStrong : tokens.color.negativeSoft}`,
                  borderRadius: tokens.radius.large,
                }}
              >
                <CardContent>
                  <Typography
                    variant="body2"
                    sx={{ color: themeColors.textMuted }}
                  >
                    Net Balance
                  </Typography>
                  <Typography
                    variant="h5"
                    sx={{
                      color:
                        netActual >= 0 ? themeColors.primary : themeColors.error,
                      fontWeight: 600,
                    }}
                  >
                    {formatCurrency(netActual)}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ color: themeColors.textMuted }}
                  >
                    planned: {formatCurrency(netPlanned)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {otherCurrencyNote(otherCurrencies) && (
            <Alert severity="info" sx={{ mb: 3 }}>
              {otherCurrencyNote(otherCurrencies)}
            </Alert>
          )}

          {/* Tabs */}
          <Box
            sx={{
              background: tokens.color.surface,
              border: `1px solid ${tokens.color.line}`,
              borderRadius: tokens.radius.large,
              overflow: "hidden",
            }}
          >
            <Tabs
              value={activeTab}
              onChange={(_, v) => setActiveTab(v)}
              sx={{
                borderBottom: `1px solid ${tokens.color.line}`,
                "& .MuiTab-root": {
                  color: themeColors.textMuted,
                  "&.Mui-selected": {
                    color: themeColors.primary,
                  },
                },
                "& .MuiTabs-indicator": {
                  background: themeColors.primary,
                },
              }}
            >
              <Tab label="All Items" />
              <Tab label="Categories" />
            </Tabs>

            {activeTab === 0 && (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: themeColors.textMuted }}>
                        Name
                      </TableCell>
                      <TableCell sx={{ color: themeColors.textMuted }}>
                        Category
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
                        Status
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
                          colSpan={6}
                          sx={{
                            textAlign: "center",
                            py: 6,
                            color: themeColors.textMuted,
                          }}
                        >
                          No budget entries for this month
                        </TableCell>
                      </TableRow>
                    ) : (
                      items.map((item) => (
                        <TableRow
                          key={item.id}
                          sx={{
                            "&:hover": {
                              background: tokens.color.primarySoft,
                            },
                          }}
                        >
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
                                  background: tokens.color.primarySoft,
                                  color: themeColors.secondary,
                                }}
                              />
                            )}
                          </TableCell>
                          <TableCell sx={{ color: themeColors.textSecondary }}>
                            {item.category?.name || "—"}
                          </TableCell>
                          <TableCell>
                            <Chip
                              icon={
                                TYPE_ICONS[item.category?.type || "EXPENSE"]
                              }
                              label={item.category?.type || "EXPENSE"}
                              size="small"
                              sx={{
                                background: `${TYPE_COLORS[item.category?.type || "EXPENSE"]}20`,
                                color:
                                  TYPE_COLORS[item.category?.type || "EXPENSE"],
                                "& .MuiChip-icon": {
                                  color: "inherit",
                                },
                              }}
                            />
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{
                              color:
                                TYPE_COLORS[item.category?.type || "EXPENSE"],
                              fontWeight: 500,
                            }}
                          >
                            {formatCurrency(item.amount, item.currency)}
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={item.isActual ? "Actual" : "Planned"}
                              size="small"
                              sx={{
                                background: item.isActual
                                  ? tokens.color.positiveSoft
                                  : tokens.color.line,
                                color: item.isActual
                                  ? themeColors.success
                                  : themeColors.textMuted,
                              }}
                            />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            <IconButton size="small" aria-label={`Edit ${item.name}`} onClick={() => openEditItem(item)} sx={{ color: themeColors.textMuted }}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              aria-label={`Delete ${item.name}`}
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget({ kind: "item", id: item.id, name: item.name });
                              }}
                              sx={{ color: themeColors.textMuted }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {activeTab === 1 && (
              <Grid container spacing={2} sx={{ p: 3 }}>
                {categories.map((cat) => {
                  const catItems = items.filter(
                    (i) => i.category?.id === cat.id,
                  );
                  const actual = catItems
                    .filter((i) => i.isActual && i.currency === money.currency)
                    .reduce((sum, i) => sum + i.amount, 0);
                  const utilization = cat.monthlyLimit
                    ? (actual / cat.monthlyLimit) * 100
                    : 0;

                  return (
                    <Grid
                      key={cat.id}
                      size={{
                        xs: 12,
                        sm: 6,
                        md: 4
                      }}>
                      <Card
                        sx={{
                          background: tokens.color.line,
                          border: `1px solid ${TYPE_COLORS[cat.type]}30`,
                          borderRadius: tokens.radius.medium,
                        }}
                      >
                        <CardContent>
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              mb: 2,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <Box
                                sx={{
                                  color: TYPE_COLORS[cat.type],
                                }}
                              >
                                {TYPE_ICONS[cat.type]}
                              </Box>
                              <Typography
                                sx={{
                                  color: themeColors.textPrimary,
                                  fontWeight: 500,
                                }}
                              >
                                {cat.name}
                              </Typography>
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                              <Chip
                                label={cat.type}
                                size="small"
                                sx={{
                                  fontSize: "0.65rem",
                                  background: `${TYPE_COLORS[cat.type]}20`,
                                  color: TYPE_COLORS[cat.type],
                                }}
                              />
                              <IconButton size="small" aria-label={`Edit ${cat.name}`} onClick={() => openEditCategory(cat)} sx={{ color: themeColors.textMuted }}>
                                <EditIcon fontSize="small" />
                              </IconButton>
                              <IconButton
                                size="small"
                                aria-label={`Delete ${cat.name}`}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget({ kind: "category", id: cat.id, name: cat.name });
                                }}
                                sx={{ color: themeColors.textMuted }}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          </Box>

                          <Typography
                            variant="h6"
                            sx={{
                              color: TYPE_COLORS[cat.type],
                              fontWeight: 600,
                            }}
                          >
                            {formatCurrency(actual)}
                          </Typography>

                          {cat.monthlyLimit && (
                            <>
                              <Typography
                                variant="caption"
                                sx={{ color: themeColors.textMuted }}
                              >
                                of {formatCurrency(cat.monthlyLimit)} limit
                              </Typography>
                              <LinearProgress
                                variant="determinate"
                                value={Math.min(utilization, 100)}
                                sx={{
                                  mt: 1,
                                  height: 4,
                                  borderRadius: 2,
                                  background: tokens.color.surfaceRaised,
                                  "& .MuiLinearProgress-bar": {
                                    background:
                                      utilization > 100
                                        ? themeColors.error
                                        : TYPE_COLORS[cat.type],
                                  },
                                }}
                              />
                            </>
                          )}
                        </CardContent>
                      </Card>
                    </Grid>
                  );
                })}
              </Grid>
            )}
          </Box>

          {/* Add Budget Item Dialog */}
          <Dialog
            open={dialogOpen}
            onClose={closeDialogs}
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
              {editingItemId ? "Edit Budget Entry" : "Add Budget Entry"}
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
                <FormControl fullWidth>
                  <InputLabel>Category</InputLabel>
                  <Select
                    value={formData.categoryId}
                    onChange={(e) =>
                      setFormData({ ...formData, categoryId: e.target.value })
                    }
                    label="Category"
                  >
                    {categories.map((cat) => (
                      <MenuItem key={cat.id} value={cat.id}>
                        {cat.name} ({cat.type})
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <TextField
                  label="Name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  fullWidth
                />

                <Box sx={{ display: "flex", gap: 2 }}>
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

                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={formData.isActual ? "actual" : "planned"}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        isActual: e.target.value === "actual",
                      })
                    }
                    label="Status"
                  >
                    <MenuItem value="actual">
                      Actual (Already happened)
                    </MenuItem>
                    <MenuItem value="planned">Planned (Expected)</MenuItem>
                  </Select>
                </FormControl>
              </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button onClick={closeDialogs} disabled={saving}>Cancel</Button>
              <Button
                variant="contained"
                onClick={handleSaveItem}
                disabled={
                  saving || !formData.categoryId || !formData.name || !formData.amount
                }
                sx={{ background: themeColors.primary }}
              >
                {saving ? "Saving..." : editingItemId ? "Save Entry" : "Add Entry"}
              </Button>
            </DialogActions>
          </Dialog>

          {/* Add Category Dialog */}
          <Dialog
            open={categoryDialogOpen}
            onClose={closeDialogs}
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
              {editingCategoryId ? "Edit Budget Category" : "Create Budget Category"}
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
                  label="Category Name"
                  value={categoryFormData.name}
                  onChange={(e) =>
                    setCategoryFormData({
                      ...categoryFormData,
                      name: e.target.value,
                    })
                  }
                  fullWidth
                />

                <FormControl fullWidth>
                  <InputLabel>Type</InputLabel>
                  <Select
                    value={categoryFormData.type}
                    onChange={(e) =>
                      setCategoryFormData({
                        ...categoryFormData,
                        type: e.target.value,
                      })
                    }
                    label="Type"
                  >
                    <MenuItem value="INCOME">Income</MenuItem>
                    <MenuItem value="EXPENSE">Expense</MenuItem>
                    <MenuItem value="SAVINGS">Savings</MenuItem>
                    <MenuItem value="INVESTMENT">Investment</MenuItem>
                  </Select>
                </FormControl>

                <TextField
                  label="Monthly Limit (optional)"
                  type="number"
                  value={categoryFormData.monthlyLimit}
                  onChange={(e) =>
                    setCategoryFormData({
                      ...categoryFormData,
                      monthlyLimit: e.target.value,
                    })
                  }
                  fullWidth
                  slotProps={{
                    input: { startAdornment: money.symbol }
                  }}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button onClick={closeDialogs} disabled={saving}>
                Cancel
              </Button>
              <Button
                variant="contained"
                onClick={handleSaveCategory}
                disabled={saving || !categoryFormData.name}
                sx={{ background: themeColors.primary }}
              >
                {saving ? "Saving..." : editingCategoryId ? "Save Category" : "Create Category"}
              </Button>
            </DialogActions>
          </Dialog>

          <ConfirmDelete
            open={deleteTarget !== null}
            title={deleteTarget?.kind === "category" ? "Delete this category?" : "Delete this entry?"}
            text={
              deleteTarget?.kind === "category"
                ? `"${deleteTarget.name}" is removed from the lists. Entries already booked to it stay in your history.`
                : `"${deleteTarget?.name ?? ""}" will be removed from this month. This cannot be undone.`
            }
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
