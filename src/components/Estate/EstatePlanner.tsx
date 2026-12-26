"use client";

// =============================================================================
// EstatePlanner Component - Estate document management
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
  Tooltip,
  CircularProgress,
  Alert,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListItemSecondaryAction,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import DescriptionIcon from "@mui/icons-material/Description";
import GavelIcon from "@mui/icons-material/Gavel";
import WarningIcon from "@mui/icons-material/Warning";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ScheduleIcon from "@mui/icons-material/Schedule";
import { themeColors } from "@/lib/theme-constants";
import { PageNotice, useNotice } from "@/components/Notice";
import { jsonInit, requestJson } from "@/lib/client-api";
import { DocumentForm } from "./DocumentForm";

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
  notarized: boolean;
  beneficiaries: Array<{ id: string; name: string }>;
}

interface AlertItem {
  id: string;
  title: string;
  type: string;
  nextReviewDate?: string;
  expiryDate?: string;
}

const DOCUMENT_LABELS: Record<string, string> = {
  WILL: "Will",
  LIVING_WILL: "Living Will",
  POWER_OF_ATTORNEY: "Power of Attorney",
  HEALTHCARE_PROXY: "Healthcare Proxy",
  TRUST: "Trust",
  BENEFICIARY_DESIGNATION: "Beneficiary Designation",
  LETTER_OF_INSTRUCTION: "Letter of Instruction",
  GUARDIAN_DESIGNATION: "Guardian Designation",
  OTHER: "Other",
};

const DOCUMENT_ICONS: Record<string, React.ReactNode> = {
  WILL: <GavelIcon />,
  LIVING_WILL: <DescriptionIcon />,
  POWER_OF_ATTORNEY: <DescriptionIcon />,
  HEALTHCARE_PROXY: <DescriptionIcon />,
  TRUST: <GavelIcon />,
  BENEFICIARY_DESIGNATION: <DescriptionIcon />,
  LETTER_OF_INSTRUCTION: <DescriptionIcon />,
  GUARDIAN_DESIGNATION: <DescriptionIcon />,
  OTHER: <DescriptionIcon />,
};

const STATUS_COLORS: Record<string, string> = {
  DRAFT: themeColors.warning,
  REVIEW: themeColors.secondary,
  ACTIVE: themeColors.success,
  SUPERSEDED: themeColors.textSecondary,
  REVOKED: themeColors.error,
};

export function EstatePlanner() {
  const [plans, setPlans] = useState<EstatePlan[]>([]);
  const [alerts, setAlerts] = useState<{
    needsReview: AlertItem[];
    expired: AlertItem[];
  }>({
    needsReview: [],
    expired: [],
  });
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<EstatePlan | null>(null);

  const notice = useNotice();

  const fetchPlans = useCallback(async () => {
    try {
      const data = await requestJson<{ plans: EstatePlan[]; alerts: { needsReview: AlertItem[]; expired: AlertItem[] } }>(
        "/api/estate",
        undefined,
        "Could not load the documents",
      );
      setPlans(data.plans);
      setAlerts(data.alerts);
    } catch (error) {
      notice.fail(error, "Could not load the documents. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this document?")) return;

    try {
      await requestJson(`/api/estate/${id}`, jsonInit("DELETE"), "The document was not deleted");
      fetchPlans();
    } catch (error) {
      notice.fail(error, "The document was not deleted. Try again.");
    }
  };

  const handleFormClose = () => {
    setFormOpen(false);
    setEditingPlan(null);
  };

  const handleFormSuccess = () => {
    handleFormClose();
    fetchPlans();
  };

  const handleEdit = (plan: EstatePlan) => {
    setEditingPlan(plan);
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
              <GavelIcon sx={{ color: themeColors.primary, fontSize: 32 }} />
              <Typography variant="h5" sx={{ color: themeColors.textPrimary }}>
                Estate Planning Documents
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
              Add Document
            </Button>
          </Box>

          {/* Alerts */}
          {(alerts.needsReview.length > 0 || alerts.expired.length > 0) && (
            <Box sx={{ mb: 3 }}>
              {alerts.expired.length > 0 && (
                <Alert
                  severity="error"
                  icon={<WarningIcon />}
                  sx={{ mb: 1, bgcolor: themeColors.error + "20" }}
                >
                  {alerts.expired.length} document(s) have expired and need
                  attention
                </Alert>
              )}
              {alerts.needsReview.length > 0 && (
                <Alert
                  severity="warning"
                  icon={<ScheduleIcon />}
                  sx={{ bgcolor: themeColors.warning + "20" }}
                >
                  {alerts.needsReview.length} document(s) are due for review
                </Alert>
              )}
            </Box>
          )}

          {/* Documents List */}
          {plans.length === 0 ? (
            <Box
              sx={{
                textAlign: "center",
                py: 4,
                bgcolor: themeColors.surfaceRaised,
                borderRadius: 2,
              }}
            >
              <DescriptionIcon
                sx={{ fontSize: 48, color: themeColors.textSecondary, mb: 1 }}
              />
              <Typography sx={{ color: themeColors.textSecondary }}>
                No documents yet
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textMuted, mt: 1 }}
              >
                Start by adding a will, power of attorney, or other important
                documents
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {plans.map((plan) => (
                <ListItem
                  key={plan.id}
                  sx={{
                    mb: 1,
                    bgcolor: themeColors.surfaceRaised,
                    borderRadius: 2,
                    border: `1px solid ${themeColors.surface}`,
                  }}
                >
                  <ListItemIcon sx={{ color: themeColors.primary }}>
                    {DOCUMENT_ICONS[plan.documentType] || <DescriptionIcon />}
                  </ListItemIcon>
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
                          {plan.title}
                        </Typography>
                        <Chip
                          label={plan.status}
                          size="small"
                          sx={{
                            bgcolor: STATUS_COLORS[plan.status] + "20",
                            color: STATUS_COLORS[plan.status],
                            fontSize: "0.7rem",
                          }}
                        />
                        {plan.notarized && (
                          <Tooltip title="Notarized">
                            <CheckCircleIcon
                              sx={{ color: themeColors.success, fontSize: 18 }}
                            />
                          </Tooltip>
                        )}
                      </Box>
                    }
                    secondary={
                      <Box
                        component="span"
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 0.5,
                        }}
                      >
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textSecondary }}
                        >
                          {DOCUMENT_LABELS[plan.documentType]} • Created{" "}
                          {new Date(plan.createdDate).toLocaleDateString()}
                        </Typography>
                        {plan.attorney && (
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            Attorney: {plan.attorney}
                          </Typography>
                        )}
                        {plan.beneficiaries.length > 0 && (
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            Beneficiaries:{" "}
                            {plan.beneficiaries.map((b) => b.name).join(", ")}
                          </Typography>
                        )}
                      </Box>
                    }
                  />
                  <ListItemSecondaryAction>
                    <Tooltip title="Edit">
                      <IconButton
                        size="small"
                        onClick={() => handleEdit(plan)}
                        sx={{ color: themeColors.textSecondary }}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton
                        size="small"
                        onClick={() => handleDelete(plan.id)}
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
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: { sx: { bgcolor: themeColors.surface } }
        }}
      >
        <DocumentForm
          plan={editingPlan}
          onSuccess={handleFormSuccess}
          onCancel={handleFormClose}
        />
      </Dialog>
    </>
  );
}
