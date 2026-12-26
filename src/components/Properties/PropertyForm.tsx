"use client";

// =============================================================================
// PropertyForm Component - Add/Edit property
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

interface Property {
  id: string;
  name: string;
  propertyType: string;
  address: string | null;
  city: string | null;
  state?: string | null;
  country: string;
  postalCode?: string | null;
  purchasePrice: number;
  currentValue: number;
  currency?: string;
  purchaseDate: string;
  ownershipPercent: number;
  squareMeters?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  yearBuilt?: number | null;
  rentalIncome: number | null;
  monthlyExpenses: number | null;
  annualTaxes?: number | null;
  annualInsurance?: number | null;
  hoaFees?: number | null;
  isRental: boolean;
  isPrimaryResidence: boolean;
  isVacationHome: boolean;
  notes?: string | null;
}

interface PropertyFormProps {
  property?: Property | null;
  onSuccess: () => void;
  onCancel: () => void;
}

const PROPERTY_TYPES = [
  { value: "HOUSE", label: "House" },
  { value: "APARTMENT", label: "Apartment" },
  { value: "CONDO", label: "Condo" },
  { value: "TOWNHOUSE", label: "Townhouse" },
  { value: "DUPLEX", label: "Duplex" },
  { value: "MULTI_FAMILY", label: "Multi-Family" },
  { value: "COMMERCIAL", label: "Commercial" },
  { value: "LAND", label: "Land" },
  { value: "OTHER", label: "Other" },
];

export function PropertyForm({
  property,
  onSuccess,
  onCancel,
}: PropertyFormProps) {
  const isEditing = !!property;
  const money = useMoney();

  const [formData, setFormData] = useState({
    name: property?.name || "",
    propertyType: property?.propertyType || "HOUSE",
    address: property?.address || "",
    city: property?.city || "",
    state: property?.state || "",
    country: property?.country || "DE",
    currency: property?.currency || money.currency,
    postalCode: property?.postalCode || "",
    purchasePrice: property?.purchasePrice || "",
    currentValue: property?.currentValue || "",
    purchaseDate: property?.purchaseDate
      ? new Date(property.purchaseDate).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    ownershipPercent: property?.ownershipPercent || 100,
    squareMeters: property?.squareMeters || "",
    bedrooms: property?.bedrooms || "",
    bathrooms: property?.bathrooms || "",
    yearBuilt: property?.yearBuilt || "",
    rentalIncome: property?.rentalIncome || "",
    monthlyExpenses: property?.monthlyExpenses || "",
    annualTaxes: property?.annualTaxes || "",
    annualInsurance: property?.annualInsurance || "",
    hoaFees: property?.hoaFees || "",
    isRental: property?.isRental || false,
    isPrimaryResidence: property?.isPrimaryResidence || false,
    isVacationHome: property?.isVacationHome || false,
    notes: property?.notes || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (
      !formData.name ||
      !formData.propertyType ||
      !formData.purchasePrice ||
      !formData.currentValue ||
      !formData.purchaseDate
    ) {
      setError(
        "Name, type, purchase price, current value, and date are required",
      );
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEditing
        ? `/api/properties/${property.id}`
        : "/api/properties";
      const method = isEditing ? "PUT" : "POST";

      await requestJson(
        url,
        jsonInit(method, {
            ...formData,
            purchasePrice: parseFloat(formData.purchasePrice as string),
            currentValue: parseFloat(formData.currentValue as string),
            squareMeters: formData.squareMeters
              ? parseFloat(formData.squareMeters as string)
              : null,
            bedrooms: formData.bedrooms
              ? parseInt(formData.bedrooms as string)
              : null,
            bathrooms: formData.bathrooms
              ? parseInt(formData.bathrooms as string)
              : null,
            yearBuilt: formData.yearBuilt
              ? parseInt(formData.yearBuilt as string)
              : null,
            rentalIncome: formData.rentalIncome
              ? parseFloat(formData.rentalIncome as string)
              : null,
            monthlyExpenses: formData.monthlyExpenses
              ? parseFloat(formData.monthlyExpenses as string)
              : null,
            annualTaxes: formData.annualTaxes
              ? parseFloat(formData.annualTaxes as string)
              : null,
            annualInsurance: formData.annualInsurance
              ? parseFloat(formData.annualInsurance as string)
              : null,
            hoaFees: formData.hoaFees
              ? parseFloat(formData.hoaFees as string)
              : null,
          }),
        isEditing ? "The property was not saved" : "The property was not added",
      );
      onSuccess();
    } catch (err) {
      setError(messageOf(err, "The property was not saved. Try again."));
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
        {isEditing ? "Edit Property" : "Add Property"}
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

          <Box sx={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 2 }}>
            <TextField
              label="Property Name"
              value={formData.name}
              onChange={(e) => handleChange("name", e.target.value)}
              placeholder="e.g., Beach House, Investment Condo"
              required
              sx={inputStyles}
            />
            <FormControl fullWidth sx={inputStyles}>
              <InputLabel>Type</InputLabel>
              <Select
                value={formData.propertyType}
                onChange={(e) => handleChange("propertyType", e.target.value)}
                label="Type"
              >
                {PROPERTY_TYPES.map((type) => (
                  <MenuItem key={type.value} value={type.value}>
                    {type.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <TextField
            label="Address"
            value={formData.address}
            onChange={(e) => handleChange("address", e.target.value)}
            fullWidth
            sx={inputStyles}
          />

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              gap: 2,
            }}
          >
            <TextField
              label="City"
              value={formData.city}
              onChange={(e) => handleChange("city", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="State/Region"
              value={formData.state}
              onChange={(e) => handleChange("state", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="Country"
              value={formData.country}
              onChange={(e) => handleChange("country", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="Postal Code"
              value={formData.postalCode}
              onChange={(e) => handleChange("postalCode", e.target.value)}
              sx={inputStyles}
            />
          </Box>

          <Box
            sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2 }}
          >
            <TextField
              label="Purchase Price"
              type="number"
              value={formData.purchasePrice}
              onChange={(e) => handleChange("purchasePrice", e.target.value)}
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
              label="Current Value"
              type="number"
              value={formData.currentValue}
              onChange={(e) => handleChange("currentValue", e.target.value)}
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
              label="Purchase Date"
              type="date"
              value={formData.purchaseDate}
              onChange={(e) => handleChange("purchaseDate", e.target.value)}
              required
              sx={inputStyles}
              slotProps={{
                inputLabel: { shrink: true }
              }}
            />
          </Box>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr",
              gap: 2,
            }}
          >
            <TextField
              label="Square Meters"
              type="number"
              value={formData.squareMeters}
              onChange={(e) => handleChange("squareMeters", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="Bedrooms"
              type="number"
              value={formData.bedrooms}
              onChange={(e) => handleChange("bedrooms", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="Bathrooms"
              type="number"
              value={formData.bathrooms}
              onChange={(e) => handleChange("bathrooms", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="Year Built"
              type="number"
              value={formData.yearBuilt}
              onChange={(e) => handleChange("yearBuilt", e.target.value)}
              sx={inputStyles}
            />
          </Box>

          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isPrimaryResidence}
                  onChange={(e) =>
                    handleChange("isPrimaryResidence", e.target.checked)
                  }
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Primary Residence"
              sx={{ color: themeColors.textSecondary }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isRental}
                  onChange={(e) => handleChange("isRental", e.target.checked)}
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Rental Property"
              sx={{ color: themeColors.textSecondary }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isVacationHome}
                  onChange={(e) =>
                    handleChange("isVacationHome", e.target.checked)
                  }
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Vacation Home"
              sx={{ color: themeColors.textSecondary }}
            />
          </Box>

          {formData.isRental && (
            <Box
              sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}
            >
              <TextField
                label="Monthly Rental Income"
                type="number"
                value={formData.rentalIncome}
                onChange={(e) => handleChange("rentalIncome", e.target.value)}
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
                label="Monthly Expenses"
                type="number"
                value={formData.monthlyExpenses}
                onChange={(e) =>
                  handleChange("monthlyExpenses", e.target.value)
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
          )}

          <Box
            sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2 }}
          >
            <TextField
              label="Annual Taxes"
              type="number"
              value={formData.annualTaxes}
              onChange={(e) => handleChange("annualTaxes", e.target.value)}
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
              label="Annual Insurance"
              type="number"
              value={formData.annualInsurance}
              onChange={(e) => handleChange("annualInsurance", e.target.value)}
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
              label="Monthly HOA"
              type="number"
              value={formData.hoaFees}
              onChange={(e) => handleChange("hoaFees", e.target.value)}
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

          <TextField
            label="Notes"
            value={formData.notes}
            onChange={(e) => handleChange("notes", e.target.value)}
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
          {loading ? "Saving..." : isEditing ? "Update" : "Add Property"}
        </Button>
      </DialogActions>
    </>
  );
}
