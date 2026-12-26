"use client";

// =============================================================================
// HealthcareExpenses Component - Display and manage healthcare expenses
// =============================================================================

import { useState, useEffect, useCallback } from "react";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, requestJson } from "@/lib/client-api";
import { otherCurrencyNote } from "@/lib/display-currency";
import {
  Box,
  Card,
  CardContent,
  Typography,
  IconButton,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  CircularProgress,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  SelectChangeEvent,
  Button,
  Dialog,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import LocalHospitalIcon from "@mui/icons-material/LocalHospital";
import ReceiptIcon from "@mui/icons-material/Receipt";
import { themeColors } from "@/lib/theme-constants";
import { ExpenseForm } from "./ExpenseForm";
import { tokens } from "@/theme/tokens";

interface HealthcareExpense {
  id: string;
  name: string;
  description: string | null;
  category: string;
  provider: string | null;
  amount: number;
  currency: string;
  insuranceCovered: number;
  outOfPocket: number;
  date: string;
  isRecurring: boolean;
  isTaxDeductible: boolean;
}

interface CategoryBreakdown {
  category: string;
  totalAmount: number;
  totalOutOfPocket: number;
  count: number;
}

interface HealthcareExpensesProps {
  year?: number;
  onUpdate?: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  INSURANCE_PREMIUM: "Insurance Premium",
  DOCTOR_VISIT: "Doctor Visit",
  SPECIALIST: "Specialist",
  HOSPITAL: "Hospital",
  SURGERY: "Surgery",
  DENTAL: "Dental",
  VISION: "Vision",
  MENTAL_HEALTH: "Mental Health",
  PRESCRIPTION: "Prescription",
  MEDICAL_EQUIPMENT: "Medical Equipment",
  THERAPY: "Therapy",
  PREVENTIVE: "Preventive Care",
  EMERGENCY: "Emergency",
  LONG_TERM_CARE: "Long-term Care",
  OTHER: "Other",
};

const CATEGORY_COLORS: Record<string, string> = {
  INSURANCE_PREMIUM: tokens.color.accent,
  DOCTOR_VISIT: tokens.color.positive,
  SPECIALIST: tokens.color.chart[4],
  HOSPITAL: tokens.color.negative,
  SURGERY: tokens.color.negative,
  DENTAL: tokens.color.accent,
  VISION: tokens.color.chart[0],
  MENTAL_HEALTH: tokens.color.chart[4],
  PRESCRIPTION: tokens.color.warning,
  MEDICAL_EQUIPMENT: tokens.color.chart[0],
  THERAPY: tokens.color.chart[4],
  PREVENTIVE: tokens.color.positive,
  EMERGENCY: tokens.color.negative,
  LONG_TERM_CARE: tokens.color.positive,
  OTHER: tokens.color.textMuted,
};

export function HealthcareExpenses({
  year,
  onUpdate,
}: HealthcareExpensesProps) {
  const [expenses, setExpenses] = useState<HealthcareExpense[]>([]);
  const [byCategory, setByCategory] = useState<CategoryBreakdown[]>([]);
  const [totals, setTotals] = useState({
    totalAmount: 0,
    totalInsuranceCovered: 0,
    totalOutOfPocket: 0,
    count: 0,
  });
  const money = useMoney();
  const notice = useNotice();
  const [otherCurrencies, setOtherCurrencies] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState(
    year || new Date().getFullYear(),
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<HealthcareExpense | null>(null);

  const fetchExpenses = useCallback(async () => {
    try {
      const data = await requestJson<{
        expenses: HealthcareExpense[];
        byCategory: CategoryBreakdown[];
        totals: typeof totals;
        otherCurrencies?: Record<string, number>;
      }>(`/api/healthcare?year=${selectedYear}`, undefined, "Could not load the healthcare expenses");
      setExpenses(data.expenses);
      setByCategory(data.byCategory);
      setTotals(data.totals);
      setOtherCurrencies(data.otherCurrencies ?? {});
    } catch (error) {
      notice.fail(error, "Could not load the healthcare expenses. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYear]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  const handleYearChange = (event: SelectChangeEvent<number>) => {
    setSelectedYear(event.target.value as number);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this expense?")) return;

    try {
      await requestJson(`/api/healthcare/${id}`, jsonInit("DELETE"), "The expense was not deleted");
      fetchExpenses();
      onUpdate?.();
    } catch (error) {
      notice.fail(error, "The expense was not deleted. Try again.");
    }
  };

  const handleFormClose = () => {
    setFormOpen(false);
    setEditingExpense(null);
  };

  const handleFormSuccess = () => {
    handleFormClose();
    fetchExpenses();
    onUpdate?.();
  };

  const handleEdit = (expense: HealthcareExpense) => {
    setEditingExpense(expense);
    setFormOpen(true);
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
        <CircularProgress sx={{ color: themeColors.primary }} />
      </Box>
    );
  }

  return (
    <>
      <Card sx={{ bgcolor: themeColors.surface, mb: 3 }}>
        <CardContent>
          <PageNotice message={notice.message} onClose={notice.clear} />
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 3,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <LocalHospitalIcon
                sx={{ color: themeColors.primary, fontSize: 32 }}
              />
              <Typography variant="h5" sx={{ color: themeColors.textPrimary }}>
                Healthcare Expenses
              </Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <FormControl size="small" sx={{ minWidth: 100 }}>
                <InputLabel sx={{ color: themeColors.textSecondary }}>
                  Year
                </InputLabel>
                <Select
                  value={selectedYear}
                  onChange={handleYearChange}
                  label="Year"
                  sx={{
                    color: themeColors.textPrimary,
                    ".MuiOutlinedInput-notchedOutline": {
                      borderColor: themeColors.surfaceRaised,
                    },
                  }}
                >
                  {years.map((y) => (
                    <MenuItem key={y} value={y}>
                      {y}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Button
                startIcon={<AddIcon />}
                onClick={() => setFormOpen(true)}
                sx={{
                  bgcolor: themeColors.primary,
                  color: themeColors.background,
                  "&:hover": { bgcolor: themeColors.primarySoft },
                }}
              >
                Add Expense
              </Button>
            </Box>
          </Box>

          {/* Summary Cards */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 2,
              mb: 3,
            }}
          >
            <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                Total Expenses
              </Typography>
              <Typography
                variant="h5"
                sx={{ color: themeColors.textPrimary, fontWeight: 600 }}
              >
                {money.format(totals.totalAmount, money.currency, 2)}
              </Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                Insurance Covered
              </Typography>
              <Typography
                variant="h5"
                sx={{ color: themeColors.success, fontWeight: 600 }}
              >
                {money.format(totals.totalInsuranceCovered, money.currency, 2)}
              </Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                Out of Pocket
              </Typography>
              <Typography
                variant="h5"
                sx={{ color: themeColors.error, fontWeight: 600 }}
              >
                {money.format(totals.totalOutOfPocket, money.currency, 2)}
              </Typography>
            </Box>
          </Box>

          {otherCurrencyNote(otherCurrencies) && (
            <Typography variant="body2" sx={{ color: themeColors.textSecondary, mb: 2 }}>
              {otherCurrencyNote(otherCurrencies)}
            </Typography>
          )}

          {/* Category Breakdown */}
          {byCategory.length > 0 && (
            <Box sx={{ mb: 3 }}>
              <Typography
                variant="subtitle2"
                sx={{ color: themeColors.textSecondary, mb: 1 }}
              >
                By Category
              </Typography>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                {byCategory.map((cat) => (
                  <Chip
                    key={cat.category}
                    label={`${CATEGORY_LABELS[cat.category] || cat.category}: ${money.format(cat.totalOutOfPocket, money.currency, 0)}`}
                    size="small"
                    sx={{
                      bgcolor: `${CATEGORY_COLORS[cat.category] || themeColors.surfaceRaised}20`,
                      color:
                        CATEGORY_COLORS[cat.category] ||
                        themeColors.textPrimary,
                      border: `1px solid ${CATEGORY_COLORS[cat.category] || themeColors.surface}40`,
                    }}
                  />
                ))}
              </Box>
            </Box>
          )}

          {/* Expenses Table */}
          {expenses.length === 0 ? (
            <Box
              sx={{
                textAlign: "center",
                py: 4,
                bgcolor: themeColors.surfaceRaised,
                borderRadius: 2,
              }}
            >
              <ReceiptIcon
                sx={{ fontSize: 48, color: themeColors.textSecondary, mb: 1 }}
              />
              <Typography sx={{ color: themeColors.textSecondary }}>
                No healthcare expenses recorded for {selectedYear}
              </Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ color: themeColors.textSecondary }}>
                      Date
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textSecondary }}>
                      Description
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textSecondary }}>
                      Category
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textSecondary }}
                    >
                      Amount
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textSecondary }}
                    >
                      Out of Pocket
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textSecondary }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {expenses.map((expense) => (
                    <TableRow key={expense.id} hover>
                      <TableCell sx={{ color: themeColors.textPrimary }}>
                        {new Date(expense.date).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Box>
                          <Typography
                            sx={{
                              color: themeColors.textPrimary,
                              fontSize: "0.875rem",
                            }}
                          >
                            {expense.name}
                          </Typography>
                          {expense.provider && (
                            <Typography
                              variant="caption"
                              sx={{ color: themeColors.textSecondary }}
                            >
                              {expense.provider}
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={
                            CATEGORY_LABELS[expense.category] ||
                            expense.category
                          }
                          size="small"
                          sx={{
                            bgcolor: `${CATEGORY_COLORS[expense.category] || themeColors.surfaceRaised}20`,
                            color:
                              CATEGORY_COLORS[expense.category] ||
                              themeColors.textPrimary,
                            fontSize: "0.75rem",
                          }}
                        />
                        {expense.isRecurring && (
                          <Chip
                            label="Recurring"
                            size="small"
                            sx={{
                              ml: 0.5,
                              bgcolor: themeColors.secondary + "20",
                              color: themeColors.secondary,
                              fontSize: "0.7rem",
                            }}
                          />
                        )}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: themeColors.textPrimary }}
                      >
                        {money.format(expense.amount, expense.currency, 2)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            expense.outOfPocket > 0
                              ? themeColors.error
                              : themeColors.success,
                        }}
                      >
                        {money.format(expense.outOfPocket, expense.currency, 2)}
                      </TableCell>
                      <TableCell>
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => handleEdit(expense)}
                            sx={{ color: themeColors.textSecondary }}
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            onClick={() => handleDelete(expense.id)}
                            sx={{ color: themeColors.textSecondary }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
      {/* Add/Edit Dialog */}
      <Dialog
        open={formOpen}
        onClose={handleFormClose}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: { sx: { bgcolor: themeColors.surface } }
        }}
      >
        <ExpenseForm
          expense={editingExpense}
          onSuccess={handleFormSuccess}
          onCancel={handleFormClose}
        />
      </Dialog>
    </>
  );
}
