"use client";

// =============================================================================
// MortgageDetails Component - View and manage property mortgages
// =============================================================================

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Button,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormControlLabel,
  Switch,
  Typography,
  IconButton,
  Tooltip,
  CircularProgress,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Collapse,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import { themeColors } from "@/lib/theme-constants";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { otherCurrencyNote, splitTotals, totalsByCurrency } from "@/lib/display-currency";

interface Mortgage {
  id: string;
  lender: string;
  loanNumber: string | null;
  loanType: string;
  originalAmount: number;
  currentBalance: number;
  monthlyPayment: number;
  currency?: string;
  interestRate: number;
  isFixedRate: boolean;
  termMonths: number;
  remainingMonths: number;
  startDate: string;
  endDate: string;
  status: string;
}

interface Property {
  id: string;
  name: string;
  currency?: string;
  mortgages: Mortgage[];
}

interface MortgageDetailsProps {
  property: Property;
  onClose: () => void;
  onUpdate: () => void;
}

const LOAN_TYPES = [
  { value: "FIXED", label: "Fixed Rate" },
  { value: "VARIABLE", label: "Variable Rate" },
  { value: "INTEREST_ONLY", label: "Interest Only" },
  { value: "BALLOON", label: "Balloon" },
  { value: "OTHER", label: "Other" },
];

export function MortgageDetails({
  property,
  onClose,
  onUpdate,
}: MortgageDetailsProps) {
  const money = useMoney();
  const notice = useNotice();
  const propertyCurrency = property.currency ?? money.currency;
  const [mortgages, setMortgages] = useState<Mortgage[]>(
    property.mortgages || [],
  );
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingMortgage, setEditingMortgage] = useState<Mortgage | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchMortgages = useCallback(async () => {
    try {
      const data = await requestJson<{ mortgages: Mortgage[] }>(`/api/properties/${property.id}/mortgages`, undefined, "Could not load the mortgages");
      setMortgages(data.mortgages);
    } catch (error) {
      notice.fail(error, "Could not load the mortgages. Reload the page to try again.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property.id]);

  useEffect(() => {
    fetchMortgages();
  }, [fetchMortgages]);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this mortgage?")) return;

    try {
      await requestJson(`/api/mortgages/${id}`, jsonInit("DELETE"), "The mortgage was not deleted");
      fetchMortgages();
      onUpdate();
    } catch (error) {
      notice.fail(error, "The mortgage was not deleted. Try again.");
    }
  };

  const handleFormSuccess = () => {
    setFormOpen(false);
    setEditingMortgage(null);
    fetchMortgages();
    onUpdate();
  };

  // Totals add up the mortgages in the property's currency; any other currency is listed apart
  const currencyOf = (m: Mortgage) => m.currency ?? propertyCurrency;
  const balance = splitTotals(totalsByCurrency(mortgages, currencyOf, (m) => m.currentBalance), propertyCurrency);
  const payment = splitTotals(totalsByCurrency(mortgages, currencyOf, (m) => m.monthlyPayment), propertyCurrency);
  const totalBalance = balance.total;
  const totalPayment = payment.total;

  return (
    <>
      <DialogTitle sx={{ color: themeColors.textPrimary }}>
        Mortgages for {property.name}
      </DialogTitle>
      <DialogContent>
        <PageNotice message={notice.message} onClose={notice.clear} />
        {otherCurrencyNote(balance.others) && (
          <Typography variant="body2" sx={{ color: themeColors.textSecondary, mb: 2 }}>
            {otherCurrencyNote(balance.others)}
          </Typography>
        )}
        <Box sx={{ mb: 3 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 2,
              mb: 3,
            }}
          >
            <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                Total Balance
              </Typography>
              <Typography
                variant="h5"
                sx={{ color: themeColors.error, fontWeight: 600 }}
              >
                {money.format(totalBalance, propertyCurrency, 0)}
              </Typography>
            </Box>
            <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                Total Monthly Payment
              </Typography>
              <Typography
                variant="h5"
                sx={{ color: themeColors.primary, fontWeight: 600 }}
              >
                {money.format(totalPayment, propertyCurrency, 0)}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 2 }}>
            <Button
              startIcon={<AddIcon />}
              onClick={() => setFormOpen(true)}
              sx={{
                bgcolor: themeColors.primary,
                color: themeColors.background,
                "&:hover": { bgcolor: themeColors.primarySoft },
              }}
            >
              Add Mortgage
            </Button>
          </Box>

          {mortgages.length === 0 ? (
            <Box
              sx={{
                textAlign: "center",
                py: 4,
                bgcolor: themeColors.surfaceRaised,
                borderRadius: 2,
              }}
            >
              <Typography sx={{ color: themeColors.textSecondary }}>
                No mortgages recorded for this property
              </Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ color: themeColors.textSecondary }} />
                    <TableCell sx={{ color: themeColors.textSecondary }}>
                      Lender
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textSecondary }}
                    >
                      Balance
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textSecondary }}
                    >
                      Payment
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ color: themeColors.textSecondary }}
                    >
                      Rate
                    </TableCell>
                    <TableCell sx={{ color: themeColors.textSecondary }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {mortgages.map((mortgage) => (
                    <>
                      <TableRow key={mortgage.id} hover>
                        <TableCell>
                          <IconButton
                            size="small"
                            onClick={() =>
                              setExpandedId(
                                expandedId === mortgage.id ? null : mortgage.id,
                              )
                            }
                            sx={{ color: themeColors.textSecondary }}
                          >
                            {expandedId === mortgage.id ? (
                              <ExpandLessIcon />
                            ) : (
                              <ExpandMoreIcon />
                            )}
                          </IconButton>
                        </TableCell>
                        <TableCell
                          sx={{
                            color: themeColors.textPrimary,
                            fontWeight: 600,
                          }}
                        >
                          {mortgage.lender}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ color: themeColors.error }}
                        >
                          {money.format(mortgage.currentBalance, currencyOf(mortgage), 0)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ color: themeColors.textPrimary }}
                        >
                          {money.format(mortgage.monthlyPayment, currencyOf(mortgage), 0)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ color: themeColors.primary }}
                        >
                          {mortgage.interestRate}%
                        </TableCell>
                        <TableCell>
                          <Tooltip title="Edit">
                            <IconButton
                              size="small"
                              onClick={() => {
                                setEditingMortgage(mortgage);
                                setFormOpen(true);
                              }}
                              sx={{ color: themeColors.textSecondary }}
                            >
                              <EditIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Delete">
                            <IconButton
                              size="small"
                              onClick={() => handleDelete(mortgage.id)}
                              sx={{ color: themeColors.textSecondary }}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={6} sx={{ py: 0 }}>
                          <Collapse in={expandedId === mortgage.id}>
                            <Box
                              sx={{
                                p: 2,
                                bgcolor: themeColors.surfaceRaised,
                                borderRadius: 1,
                                m: 1,
                              }}
                            >
                              <Box
                                sx={{
                                  display: "grid",
                                  gridTemplateColumns: "repeat(4, 1fr)",
                                  gap: 2,
                                }}
                              >
                                <Box>
                                  <Typography
                                    variant="caption"
                                    sx={{ color: themeColors.textSecondary }}
                                  >
                                    Type
                                  </Typography>
                                  <Typography
                                    sx={{ color: themeColors.textPrimary }}
                                  >
                                    {mortgage.loanType} (
                                    {mortgage.isFixedRate
                                      ? "Fixed"
                                      : "Variable"}
                                    )
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography
                                    variant="caption"
                                    sx={{ color: themeColors.textSecondary }}
                                  >
                                    Original Amount
                                  </Typography>
                                  <Typography
                                    sx={{ color: themeColors.textPrimary }}
                                  >
                                    {money.format(mortgage.originalAmount, currencyOf(mortgage), 0)}
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography
                                    variant="caption"
                                    sx={{ color: themeColors.textSecondary }}
                                  >
                                    Term
                                  </Typography>
                                  <Typography
                                    sx={{ color: themeColors.textPrimary }}
                                  >
                                    {mortgage.termMonths} months (
                                    {mortgage.remainingMonths} remaining)
                                  </Typography>
                                </Box>
                                <Box>
                                  <Typography
                                    variant="caption"
                                    sx={{ color: themeColors.textSecondary }}
                                  >
                                    End Date
                                  </Typography>
                                  <Typography
                                    sx={{ color: themeColors.textPrimary }}
                                  >
                                    {new Date(
                                      mortgage.endDate,
                                    ).toLocaleDateString()}
                                  </Typography>
                                </Box>
                              </Box>
                            </Box>
                          </Collapse>
                        </TableCell>
                      </TableRow>
                    </>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>

        {/* Mortgage Form */}
        <Collapse in={formOpen}>
          <MortgageForm
            propertyId={property.id}
            currency={propertyCurrency}
            mortgage={editingMortgage}
            onSuccess={handleFormSuccess}
            onCancel={() => {
              setFormOpen(false);
              setEditingMortgage(null);
            }}
          />
        </Collapse>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} sx={{ color: themeColors.primary }}>
          Close
        </Button>
      </DialogActions>
    </>
  );
}

// Mortgage Form
interface MortgageFormProps {
  propertyId: string;
  currency: string;
  mortgage?: Mortgage | null;
  onSuccess: () => void;
  onCancel: () => void;
}

function MortgageForm({
  propertyId,
  currency,
  mortgage,
  onSuccess,
  onCancel,
}: MortgageFormProps) {
  const isEditing = !!mortgage;
  const money = useMoney();

  const [formData, setFormData] = useState({
    lender: mortgage?.lender || "",
    loanNumber: mortgage?.loanNumber || "",
    loanType: mortgage?.loanType || "FIXED",
    originalAmount: mortgage?.originalAmount || "",
    currentBalance: mortgage?.currentBalance || "",
    monthlyPayment: mortgage?.monthlyPayment || "",
    currency: mortgage?.currency || currency,
    interestRate: mortgage?.interestRate || "",
    isFixedRate: mortgage?.isFixedRate ?? true,
    termMonths: mortgage?.termMonths || "",
    startDate: mortgage?.startDate
      ? new Date(mortgage.startDate).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (
      !formData.lender ||
      !formData.originalAmount ||
      !formData.currentBalance ||
      !formData.monthlyPayment ||
      !formData.interestRate ||
      !formData.termMonths
    ) {
      setError("All required fields must be filled");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEditing
        ? `/api/mortgages/${mortgage.id}`
        : `/api/properties/${propertyId}/mortgages`;
      const method = isEditing ? "PUT" : "POST";

      // The number boxes hold text; the API takes numbers.
      const body = {
        ...formData,
        originalAmount: Number(formData.originalAmount),
        currentBalance: Number(formData.currentBalance),
        monthlyPayment: Number(formData.monthlyPayment),
        interestRate: Number(formData.interestRate),
        termMonths: Number(formData.termMonths),
      };
      await requestJson(url, jsonInit(method, body), isEditing ? "The mortgage was not saved" : "The mortgage was not added");
      onSuccess();
    } catch (err) {
      setError(messageOf(err, "The mortgage was not saved. Try again."));
    } finally {
      setLoading(false);
    }
  };

  const inputStyles = {
    "& .MuiOutlinedInput-root": {
      color: themeColors.textPrimary,
      "& fieldset": { borderColor: themeColors.surfaceRaised },
      "&:hover fieldset": { borderColor: themeColors.primary },
      "&.Mui-focused fieldset": { borderColor: themeColors.primary },
    },
    "& .MuiInputLabel-root": { color: themeColors.textSecondary },
  };

  return (
    <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2, mb: 2 }}>
      <Typography variant="subtitle1" sx={{ color: themeColors.primary, mb: 2 }}>
        {isEditing ? "Edit Mortgage" : "Add Mortgage"}
      </Typography>
      {error && (
        <Box
          sx={{
            p: 1,
            mb: 2,
            bgcolor: themeColors.error + "20",
            borderRadius: 1,
            color: themeColors.error,
          }}
        >
          {error}
        </Box>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 2,
          mb: 2,
        }}
      >
        <TextField
          label="Lender"
          value={formData.lender}
          onChange={(e) => handleChange("lender", e.target.value)}
          required
          size="small"
          sx={inputStyles}
        />
        <FormControl size="small" sx={inputStyles}>
          <InputLabel>Loan Type</InputLabel>
          <Select
            value={formData.loanType}
            onChange={(e) => handleChange("loanType", e.target.value)}
            label="Loan Type"
          >
            {LOAN_TYPES.map((type) => (
              <MenuItem key={type.value} value={type.value}>
                {type.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          label="Interest Rate"
          type="number"
          value={formData.interestRate}
          onChange={(e) => handleChange("interestRate", e.target.value)}
          required
          size="small"
          sx={inputStyles}
          slotProps={{
            input: {
              endAdornment: <InputAdornment position="end">%</InputAdornment>,
            }
          }}
        />
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 2,
          mb: 2,
        }}
      >
        <TextField
          label="Original Amount"
          type="number"
          value={formData.originalAmount}
          onChange={(e) => handleChange("originalAmount", e.target.value)}
          required
          size="small"
          sx={inputStyles}
          slotProps={{
            input: {
              startAdornment: <InputAdornment position="start">{money.symbolOf(formData.currency)}</InputAdornment>,
            }
          }}
        />
        <TextField
          label="Current Balance"
          type="number"
          value={formData.currentBalance}
          onChange={(e) => handleChange("currentBalance", e.target.value)}
          required
          size="small"
          sx={inputStyles}
          slotProps={{
            input: {
              startAdornment: <InputAdornment position="start">{money.symbolOf(formData.currency)}</InputAdornment>,
            }
          }}
        />
        <TextField
          label="Monthly Payment"
          type="number"
          value={formData.monthlyPayment}
          onChange={(e) => handleChange("monthlyPayment", e.target.value)}
          required
          size="small"
          sx={inputStyles}
          slotProps={{
            input: {
              startAdornment: <InputAdornment position="start">{money.symbolOf(formData.currency)}</InputAdornment>,
            }
          }}
        />
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 2,
          mb: 2,
        }}
      >
        <TextField
          label="Term (months)"
          type="number"
          value={formData.termMonths}
          onChange={(e) => handleChange("termMonths", e.target.value)}
          required
          size="small"
          sx={inputStyles}
        />
        <TextField
          label="Start Date"
          type="date"
          value={formData.startDate}
          onChange={(e) => handleChange("startDate", e.target.value)}
          required
          size="small"
          sx={inputStyles}
          slotProps={{
            inputLabel: { shrink: true }
          }}
        />
        <FormControlLabel
          control={
            <Switch
              checked={formData.isFixedRate}
              onChange={(e) => handleChange("isFixedRate", e.target.checked)}
              sx={{
                "& .MuiSwitch-switchBase.Mui-checked": {
                  color: themeColors.primary,
                },
              }}
            />
          }
          label="Fixed Rate"
          sx={{ color: themeColors.textSecondary }}
        />
      </Box>
      <Box sx={{ display: "flex", gap: 2, justifyContent: "flex-end" }}>
        <Button onClick={onCancel} sx={{ color: themeColors.textSecondary }}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={loading}
          sx={{
            bgcolor: themeColors.primary,
            color: themeColors.background,
            "&:hover": { bgcolor: themeColors.primarySoft },
          }}
        >
          {loading ? "Saving..." : isEditing ? "Update" : "Add"}
        </Button>
      </Box>
    </Box>
  );
}
