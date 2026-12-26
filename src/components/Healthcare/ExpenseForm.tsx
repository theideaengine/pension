"use client";

// =============================================================================
// ExpenseForm Component - Add/Edit healthcare expense
// =============================================================================

import { useState } from "react";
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
  InputAdornment,
} from "@mui/material";
import { themeColors } from "@/lib/theme-constants";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";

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
  frequency?: string;
  isTaxDeductible: boolean;
  notes?: string;
}

interface ExpenseFormProps {
  expense?: HealthcareExpense | null;
  onSuccess: () => void;
  onCancel: () => void;
}

const CATEGORIES = [
  { value: "INSURANCE_PREMIUM", label: "Insurance Premium" },
  { value: "DOCTOR_VISIT", label: "Doctor Visit" },
  { value: "SPECIALIST", label: "Specialist" },
  { value: "HOSPITAL", label: "Hospital" },
  { value: "SURGERY", label: "Surgery" },
  { value: "DENTAL", label: "Dental" },
  { value: "VISION", label: "Vision" },
  { value: "MENTAL_HEALTH", label: "Mental Health" },
  { value: "PRESCRIPTION", label: "Prescription" },
  { value: "MEDICAL_EQUIPMENT", label: "Medical Equipment" },
  { value: "THERAPY", label: "Therapy" },
  { value: "PREVENTIVE", label: "Preventive Care" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "LONG_TERM_CARE", label: "Long-term Care" },
  { value: "OTHER", label: "Other" },
];

const FREQUENCIES = [
  { value: "MONTHLY", label: "Monthly" },
  { value: "QUARTERLY", label: "Quarterly" },
  { value: "YEARLY", label: "Yearly" },
];

export function ExpenseForm({
  expense,
  onSuccess,
  onCancel,
}: ExpenseFormProps) {
  const isEditing = !!expense;
  const money = useMoney();

  const [formData, setFormData] = useState({
    name: expense?.name || "",
    description: expense?.description || "",
    category: expense?.category || "DOCTOR_VISIT",
    provider: expense?.provider || "",
    amount: expense?.amount || 0,
    currency: expense?.currency || money.currency,
    insuranceCovered: expense?.insuranceCovered || 0,
    date: expense?.date
      ? new Date(expense.date).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    isRecurring: expense?.isRecurring || false,
    frequency: expense?.frequency || "MONTHLY",
    isTaxDeductible: expense?.isTaxDeductible || false,
    notes: expense?.notes || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.category || formData.amount === 0) {
      setError("Name, category, and amount are required");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEditing
        ? `/api/healthcare/${expense.id}`
        : "/api/healthcare";
      const method = isEditing ? "PUT" : "POST";

      await requestJson(url, jsonInit(method, formData), isEditing ? "The expense was not saved" : "The expense was not added");
      onSuccess();
    } catch (err) {
      setError(messageOf(err, "The expense was not saved. Try again."));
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
    <>
      <DialogTitle sx={{ color: themeColors.textPrimary }}>
        {isEditing ? "Edit Healthcare Expense" : "Add Healthcare Expense"}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
          {error && (
            <Box
              sx={{
                p: 1,
                bgcolor: themeColors.error + "20",
                borderRadius: 1,
                color: themeColors.error,
              }}
            >
              {error}
            </Box>
          )}

          <TextField
            label="Name"
            value={formData.name}
            onChange={(e) => handleChange("name", e.target.value)}
            fullWidth
            required
            sx={inputStyles}
          />

          <TextField
            label="Description"
            value={formData.description}
            onChange={(e) => handleChange("description", e.target.value)}
            fullWidth
            multiline
            rows={2}
            sx={inputStyles}
          />

          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            <FormControl fullWidth sx={inputStyles}>
              <InputLabel>Category</InputLabel>
              <Select
                value={formData.category}
                onChange={(e) => handleChange("category", e.target.value)}
                label="Category"
              >
                {CATEGORIES.map((cat) => (
                  <MenuItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Provider"
              value={formData.provider}
              onChange={(e) => handleChange("provider", e.target.value)}
              placeholder="Doctor, hospital, pharmacy..."
              sx={inputStyles}
            />
          </Box>

          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            <TextField
              label="Total Amount"
              type="number"
              value={formData.amount}
              onChange={(e) =>
                handleChange("amount", parseFloat(e.target.value) || 0)
              }
              required
              sx={inputStyles}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">{money.symbolOf(formData.currency)}</InputAdornment>
                  ),
                }
              }}
            />

            <TextField
              label="Insurance Covered"
              type="number"
              value={formData.insuranceCovered}
              onChange={(e) =>
                handleChange(
                  "insuranceCovered",
                  parseFloat(e.target.value) || 0,
                )
              }
              sx={inputStyles}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">{money.symbolOf(formData.currency)}</InputAdornment>
                  ),
                }
              }}
            />
          </Box>

          <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 1 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ color: themeColors.textSecondary }}>
                Out of Pocket:
              </span>
              <span style={{ color: themeColors.primary, fontWeight: 600 }}>
                {money.format(formData.amount - formData.insuranceCovered, formData.currency, 2)}
              </span>
            </Box>
          </Box>

          <TextField
            label="Date"
            type="date"
            value={formData.date}
            onChange={(e) => handleChange("date", e.target.value)}
            required
            sx={inputStyles}
            slotProps={{
              inputLabel: { shrink: true }
            }}
          />

          <Box sx={{ display: "flex", gap: 2 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isRecurring}
                  onChange={(e) =>
                    handleChange("isRecurring", e.target.checked)
                  }
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Recurring"
              sx={{ color: themeColors.textSecondary }}
            />

            {formData.isRecurring && (
              <FormControl sx={{ minWidth: 120, ...inputStyles }}>
                <InputLabel>Frequency</InputLabel>
                <Select
                  value={formData.frequency}
                  onChange={(e) => handleChange("frequency", e.target.value)}
                  label="Frequency"
                  size="small"
                >
                  {FREQUENCIES.map((freq) => (
                    <MenuItem key={freq.value} value={freq.value}>
                      {freq.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <FormControlLabel
              control={
                <Switch
                  checked={formData.isTaxDeductible}
                  onChange={(e) =>
                    handleChange("isTaxDeductible", e.target.checked)
                  }
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Tax Deductible"
              sx={{ color: themeColors.textSecondary }}
            />
          </Box>

          <TextField
            label="Notes"
            value={formData.notes}
            onChange={(e) => handleChange("notes", e.target.value)}
            fullWidth
            multiline
            rows={2}
            sx={inputStyles}
          />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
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
          {loading ? "Saving..." : isEditing ? "Update" : "Add Expense"}
        </Button>
      </DialogActions>
    </>
  );
}
