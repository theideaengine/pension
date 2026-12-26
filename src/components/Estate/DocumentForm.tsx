"use client";

// =============================================================================
// DocumentForm Component - Add/Edit estate document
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
} from "@mui/material";
import { themeColors } from "@/lib/theme-constants";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";

interface EstatePlan {
  id: string;
  documentType: string;
  title: string;
  description: string | null;
  status: string;
  createdDate: string;
  lastReviewDate: string | null;
  nextReviewDate: string | null;
  expiryDate: string | null;
  attorney: string | null;
  attorneyContact?: string | null;
  notarized: boolean;
  notarizedDate?: string | null;
  storageLocation?: string | null;
  notes?: string | null;
}

interface DocumentFormProps {
  plan?: EstatePlan | null;
  onSuccess: () => void;
  onCancel: () => void;
}

const DOCUMENT_TYPES = [
  { value: "WILL", label: "Will" },
  { value: "LIVING_WILL", label: "Living Will" },
  { value: "POWER_OF_ATTORNEY", label: "Power of Attorney" },
  { value: "HEALTHCARE_PROXY", label: "Healthcare Proxy" },
  { value: "TRUST", label: "Trust" },
  { value: "BENEFICIARY_DESIGNATION", label: "Beneficiary Designation" },
  { value: "LETTER_OF_INSTRUCTION", label: "Letter of Instruction" },
  { value: "GUARDIAN_DESIGNATION", label: "Guardian Designation" },
  { value: "OTHER", label: "Other" },
];

const STATUSES = [
  { value: "DRAFT", label: "Draft" },
  { value: "REVIEW", label: "Under Review" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUPERSEDED", label: "Superseded" },
  { value: "REVOKED", label: "Revoked" },
];

export function DocumentForm({ plan, onSuccess, onCancel }: DocumentFormProps) {
  const isEditing = !!plan;

  const [formData, setFormData] = useState({
    documentType: plan?.documentType || "WILL",
    title: plan?.title || "",
    description: plan?.description || "",
    status: plan?.status || "DRAFT",
    createdDate: plan?.createdDate
      ? new Date(plan.createdDate).toISOString().split("T")[0]
      : new Date().toISOString().split("T")[0],
    lastReviewDate: plan?.lastReviewDate
      ? new Date(plan.lastReviewDate).toISOString().split("T")[0]
      : "",
    nextReviewDate: plan?.nextReviewDate
      ? new Date(plan.nextReviewDate).toISOString().split("T")[0]
      : "",
    expiryDate: plan?.expiryDate
      ? new Date(plan.expiryDate).toISOString().split("T")[0]
      : "",
    attorney: plan?.attorney || "",
    attorneyContact: plan?.attorneyContact || "",
    notarized: plan?.notarized || false,
    notarizedDate: plan?.notarizedDate
      ? new Date(plan.notarizedDate).toISOString().split("T")[0]
      : "",
    storageLocation: plan?.storageLocation || "",
    notes: plan?.notes || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.title || !formData.documentType || !formData.createdDate) {
      setError("Title, document type, and created date are required");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEditing ? `/api/estate/${plan.id}` : "/api/estate";
      const method = isEditing ? "PUT" : "POST";

      await requestJson(
        url,
        jsonInit(method, {
            ...formData,
            lastReviewDate: formData.lastReviewDate || null,
            nextReviewDate: formData.nextReviewDate || null,
            expiryDate: formData.expiryDate || null,
            notarizedDate: formData.notarizedDate || null,
          }),
        isEditing ? "The document was not saved" : "The document was not added",
      );
      onSuccess();
    } catch (err) {
      setError(messageOf(err, "The document was not saved. Try again."));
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
        {isEditing ? "Edit Estate Document" : "Add Estate Document"}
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

          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            <FormControl fullWidth sx={inputStyles}>
              <InputLabel>Document Type</InputLabel>
              <Select
                value={formData.documentType}
                onChange={(e) => handleChange("documentType", e.target.value)}
                label="Document Type"
              >
                {DOCUMENT_TYPES.map((type) => (
                  <MenuItem key={type.value} value={type.value}>
                    {type.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth sx={inputStyles}>
              <InputLabel>Status</InputLabel>
              <Select
                value={formData.status}
                onChange={(e) => handleChange("status", e.target.value)}
                label="Status"
              >
                {STATUSES.map((status) => (
                  <MenuItem key={status.value} value={status.value}>
                    {status.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <TextField
            label="Title"
            value={formData.title}
            onChange={(e) => handleChange("title", e.target.value)}
            fullWidth
            required
            placeholder="e.g., Last Will and Testament"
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

          <Box
            sx={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 2 }}
          >
            <TextField
              label="Created Date"
              type="date"
              value={formData.createdDate}
              onChange={(e) => handleChange("createdDate", e.target.value)}
              required
              sx={inputStyles}
              slotProps={{
                inputLabel: { shrink: true }
              }}
            />
            <TextField
              label="Last Review"
              type="date"
              value={formData.lastReviewDate}
              onChange={(e) => handleChange("lastReviewDate", e.target.value)}
              sx={inputStyles}
              slotProps={{
                inputLabel: { shrink: true }
              }}
            />
            <TextField
              label="Next Review"
              type="date"
              value={formData.nextReviewDate}
              onChange={(e) => handleChange("nextReviewDate", e.target.value)}
              sx={inputStyles}
              slotProps={{
                inputLabel: { shrink: true }
              }}
            />
          </Box>

          <TextField
            label="Expiry Date (if applicable)"
            type="date"
            value={formData.expiryDate}
            onChange={(e) => handleChange("expiryDate", e.target.value)}
            sx={inputStyles}
            slotProps={{
              inputLabel: { shrink: true }
            }}
          />

          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            <TextField
              label="Attorney Name"
              value={formData.attorney}
              onChange={(e) => handleChange("attorney", e.target.value)}
              sx={inputStyles}
            />
            <TextField
              label="Attorney Contact"
              value={formData.attorneyContact}
              onChange={(e) => handleChange("attorneyContact", e.target.value)}
              placeholder="Phone or email"
              sx={inputStyles}
            />
          </Box>

          <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
            <FormControlLabel
              control={
                <Switch
                  checked={formData.notarized}
                  onChange={(e) => handleChange("notarized", e.target.checked)}
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Notarized"
              sx={{ color: themeColors.textSecondary }}
            />
            {formData.notarized && (
              <TextField
                label="Notarized Date"
                type="date"
                value={formData.notarizedDate}
                onChange={(e) => handleChange("notarizedDate", e.target.value)}
                size="small"
                sx={{ ...inputStyles, flex: 1 }}
                slotProps={{
                  inputLabel: { shrink: true }
                }}
              />
            )}
          </Box>

          <TextField
            label="Storage Location"
            value={formData.storageLocation}
            onChange={(e) => handleChange("storageLocation", e.target.value)}
            placeholder="e.g., Safety deposit box at XYZ Bank"
            sx={inputStyles}
          />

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
          {loading ? "Saving..." : isEditing ? "Update" : "Add Document"}
        </Button>
      </DialogActions>
    </>
  );
}
