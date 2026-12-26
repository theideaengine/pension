"use client";

// =============================================================================
// BeneficiaryList Component - Manage estate beneficiaries
// =============================================================================

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  IconButton,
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
  FormControlLabel,
  Switch,
  Tooltip,
  CircularProgress,
  InputAdornment,
  Avatar,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  ListItemSecondaryAction,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import PersonIcon from "@mui/icons-material/Person";
import FamilyRestroomIcon from "@mui/icons-material/FamilyRestroom";
import { themeColors } from "@/lib/theme-constants";
import { PageNotice, useNotice } from "@/components/Notice";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";

interface Beneficiary {
  id: string;
  name: string;
  relationship: string;
  contactInfo: string | null;
  percentage: number | null;
  specificAssets: string | null;
  isPrimary: boolean;
  isContingent: boolean;
  isMinor: boolean;
  trustee: string | null;
  ageOfInheritance: number | null;
  notes: string | null;
}

interface BeneficiarySummary {
  totalBeneficiaries: number;
  primaryBeneficiaries: number;
  contingentBeneficiaries: number;
  totalPercentageAllocated: number;
  remainingPercentage: number;
}

export function BeneficiaryList() {
  const notice = useNotice();
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [summary, setSummary] = useState<BeneficiarySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBeneficiary, setEditingBeneficiary] =
    useState<Beneficiary | null>(null);

  const fetchBeneficiaries = useCallback(async () => {
    try {
      const data = await requestJson<{ beneficiaries: Beneficiary[]; summary: BeneficiarySummary }>(
        "/api/estate/beneficiaries",
        undefined,
        "Could not load the beneficiaries",
      );
      setBeneficiaries(data.beneficiaries);
      setSummary(data.summary);
    } catch (error) {
      notice.fail(error, "Could not load the beneficiaries. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchBeneficiaries();
  }, [fetchBeneficiaries]);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to remove this beneficiary?")) return;

    try {
      await requestJson(`/api/estate/beneficiaries/${id}`, jsonInit("DELETE"), "The beneficiary was not removed");
      fetchBeneficiaries();
    } catch (error) {
      notice.fail(error, "The beneficiary was not removed. Try again.");
    }
  };

  const handleFormClose = () => {
    setFormOpen(false);
    setEditingBeneficiary(null);
  };

  const handleFormSuccess = () => {
    handleFormClose();
    fetchBeneficiaries();
  };

  const handleEdit = (beneficiary: Beneficiary) => {
    setEditingBeneficiary(beneficiary);
    setFormOpen(true);
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
        <CircularProgress sx={{ color: themeColors.primary }} />
      </Box>
    );
  }

  return (
    <>
      <Card sx={{ bgcolor: themeColors.surface }}>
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
              <FamilyRestroomIcon
                sx={{ color: themeColors.primary, fontSize: 32 }}
              />
              <Typography variant="h5" sx={{ color: themeColors.textPrimary }}>
                Beneficiaries
              </Typography>
            </Box>
            <Button
              startIcon={<AddIcon />}
              onClick={() => setFormOpen(true)}
              sx={{
                bgcolor: themeColors.primary,
                color: themeColors.background,
                "&:hover": { bgcolor: themeColors.primarySoft },
              }}
            >
              Add Beneficiary
            </Button>
          </Box>

          {/* Summary */}
          {summary && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                gap: 2,
                mb: 3,
              }}
            >
              <Box
                sx={{
                  p: 2,
                  bgcolor: themeColors.surfaceRaised,
                  borderRadius: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.primary, fontWeight: 600 }}
                >
                  {summary.totalBeneficiaries}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Total
                </Typography>
              </Box>
              <Box
                sx={{
                  p: 2,
                  bgcolor: themeColors.surfaceRaised,
                  borderRadius: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.success, fontWeight: 600 }}
                >
                  {summary.primaryBeneficiaries}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Primary
                </Typography>
              </Box>
              <Box
                sx={{
                  p: 2,
                  bgcolor: themeColors.surfaceRaised,
                  borderRadius: 2,
                  textAlign: "center",
                }}
              >
                <Typography
                  variant="h4"
                  sx={{ color: themeColors.secondary, fontWeight: 600 }}
                >
                  {summary.totalPercentageAllocated}%
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Allocated
                </Typography>
              </Box>
            </Box>
          )}

          {/* Beneficiaries List */}
          {beneficiaries.length === 0 ? (
            <Box
              sx={{
                textAlign: "center",
                py: 4,
                bgcolor: themeColors.surfaceRaised,
                borderRadius: 2,
              }}
            >
              <PersonIcon
                sx={{ fontSize: 48, color: themeColors.textSecondary, mb: 1 }}
              />
              <Typography sx={{ color: themeColors.textSecondary }}>
                No beneficiaries yet. Add one with the button above.
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {beneficiaries.map((beneficiary) => (
                <ListItem
                  key={beneficiary.id}
                  sx={{
                    mb: 1,
                    bgcolor: themeColors.surfaceRaised,
                    borderRadius: 2,
                    border: `1px solid ${themeColors.surface}`,
                  }}
                >
                  <ListItemAvatar>
                    <Avatar sx={{ bgcolor: themeColors.primary + "30" }}>
                      <PersonIcon sx={{ color: themeColors.primary }} />
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        <Typography
                          sx={{
                            color: themeColors.textPrimary,
                            fontWeight: 600,
                          }}
                        >
                          {beneficiary.name}
                        </Typography>
                        {beneficiary.isPrimary && (
                          <Chip
                            label="Primary"
                            size="small"
                            sx={{
                              bgcolor: themeColors.success + "20",
                              color: themeColors.success,
                              fontSize: "0.7rem",
                            }}
                          />
                        )}
                        {beneficiary.isContingent && (
                          <Chip
                            label="Contingent"
                            size="small"
                            sx={{
                              bgcolor: themeColors.secondary + "20",
                              color: themeColors.secondary,
                              fontSize: "0.7rem",
                            }}
                          />
                        )}
                        {beneficiary.isMinor && (
                          <Chip
                            label="Minor"
                            size="small"
                            sx={{
                              bgcolor: themeColors.warning + "20",
                              color: themeColors.warning,
                              fontSize: "0.7rem",
                            }}
                          />
                        )}
                      </Box>
                    }
                    secondary={
                      <Box component="span">
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textSecondary }}
                        >
                          {beneficiary.relationship}
                          {beneficiary.percentage !== null &&
                            ` • ${beneficiary.percentage}%`}
                        </Typography>
                        {beneficiary.specificAssets && (
                          <Typography
                            variant="caption"
                            sx={{
                              color: themeColors.textMuted,
                              display: "block",
                            }}
                          >
                            Assets: {beneficiary.specificAssets}
                          </Typography>
                        )}
                      </Box>
                    }
                  />
                  <ListItemSecondaryAction>
                    <Tooltip title="Edit">
                      <IconButton
                        size="small"
                        onClick={() => handleEdit(beneficiary)}
                        sx={{ color: themeColors.textSecondary }}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Remove">
                      <IconButton
                        size="small"
                        onClick={() => handleDelete(beneficiary.id)}
                        sx={{ color: themeColors.textSecondary }}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </ListItemSecondaryAction>
                </ListItem>
              ))}
            </List>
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
        <BeneficiaryForm
          beneficiary={editingBeneficiary}
          onSuccess={handleFormSuccess}
          onCancel={handleFormClose}
        />
      </Dialog>
    </>
  );
}

// Beneficiary Form Component
interface BeneficiaryFormProps {
  beneficiary?: Beneficiary | null;
  onSuccess: () => void;
  onCancel: () => void;
}

function BeneficiaryForm({
  beneficiary,
  onSuccess,
  onCancel,
}: BeneficiaryFormProps) {
  const isEditing = !!beneficiary;

  const [formData, setFormData] = useState({
    name: beneficiary?.name || "",
    relationship: beneficiary?.relationship || "",
    contactInfo: beneficiary?.contactInfo || "",
    percentage: beneficiary?.percentage || "",
    specificAssets: beneficiary?.specificAssets || "",
    isPrimary: beneficiary?.isPrimary ?? true,
    isContingent: beneficiary?.isContingent || false,
    isMinor: beneficiary?.isMinor || false,
    trustee: beneficiary?.trustee || "",
    ageOfInheritance: beneficiary?.ageOfInheritance || "",
    notes: beneficiary?.notes || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.relationship) {
      setError("Name and relationship are required");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const url = isEditing
        ? `/api/estate/beneficiaries/${beneficiary.id}`
        : "/api/estate/beneficiaries";
      const method = isEditing ? "PUT" : "POST";

      await requestJson(
        url,
        jsonInit(method, {
            ...formData,
            percentage: formData.percentage
              ? parseFloat(formData.percentage as string)
              : null,
            ageOfInheritance: formData.ageOfInheritance
              ? parseInt(formData.ageOfInheritance as string)
              : null,
          }),
        isEditing ? "The beneficiary was not saved" : "The beneficiary was not added",
      );
      onSuccess();
    } catch (err) {
      setError(messageOf(err, "The beneficiary was not saved. Try again."));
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

  const relationships = [
    "Spouse",
    "Child",
    "Parent",
    "Sibling",
    "Grandchild",
    "Friend",
    "Charity",
    "Trust",
    "Other",
  ];

  return (
    <>
      <DialogTitle sx={{ color: themeColors.textPrimary }}>
        {isEditing ? "Edit Beneficiary" : "Add Beneficiary"}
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

          <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
            <FormControl fullWidth sx={inputStyles}>
              <InputLabel>Relationship</InputLabel>
              <Select
                value={formData.relationship}
                onChange={(e) => handleChange("relationship", e.target.value)}
                label="Relationship"
              >
                {relationships.map((rel) => (
                  <MenuItem key={rel} value={rel}>
                    {rel}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              label="Percentage"
              type="number"
              value={formData.percentage}
              onChange={(e) => handleChange("percentage", e.target.value)}
              sx={inputStyles}
              slotProps={{
                input: {
                  endAdornment: <InputAdornment position="end">%</InputAdornment>,
                }
              }}
            />
          </Box>

          <TextField
            label="Contact Information"
            value={formData.contactInfo}
            onChange={(e) => handleChange("contactInfo", e.target.value)}
            placeholder="Phone, email, or address"
            sx={inputStyles}
          />

          <TextField
            label="Specific Assets"
            value={formData.specificAssets}
            onChange={(e) => handleChange("specificAssets", e.target.value)}
            placeholder="e.g., Family home, Investment account"
            multiline
            rows={2}
            sx={inputStyles}
          />

          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isPrimary}
                  onChange={(e) => handleChange("isPrimary", e.target.checked)}
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Primary"
              sx={{ color: themeColors.textSecondary }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isContingent}
                  onChange={(e) =>
                    handleChange("isContingent", e.target.checked)
                  }
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Contingent"
              sx={{ color: themeColors.textSecondary }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={formData.isMinor}
                  onChange={(e) => handleChange("isMinor", e.target.checked)}
                  sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                      color: themeColors.primary,
                    },
                  }}
                />
              }
              label="Minor"
              sx={{ color: themeColors.textSecondary }}
            />
          </Box>

          {formData.isMinor && (
            <Box
              sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}
            >
              <TextField
                label="Trustee"
                value={formData.trustee}
                onChange={(e) => handleChange("trustee", e.target.value)}
                sx={inputStyles}
              />
              <TextField
                label="Age of Inheritance"
                type="number"
                value={formData.ageOfInheritance}
                onChange={(e) =>
                  handleChange("ageOfInheritance", e.target.value)
                }
                sx={inputStyles}
              />
            </Box>
          )}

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
          {loading ? "Saving..." : isEditing ? "Update" : "Add Beneficiary"}
        </Button>
      </DialogActions>
    </>
  );
}
