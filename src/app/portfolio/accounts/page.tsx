// =============================================================================
// PENSION - Portfolio Accounts Page (C3 Design System)
// =============================================================================

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Alert,
  Box,
  Container,
  Typography,
  Grid,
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
  Chip,
} from "@mui/material";
import {
  Add as AddIcon,
  AccountBalance as AccountBalanceIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  ArrowBack as ArrowBackIcon,
  Savings as SavingsIcon,
  CreditCard as CreditCardIcon,
  CurrencyBitcoin as CryptoIcon,
} from "@mui/icons-material";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { tokens } from "@/theme/tokens";
import { ConfirmDelete, PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES } from "@/lib/display-currency";

interface Account {
  id: string;
  name: string;
  type: string;
  provider: string | null;
  accountNumber: string | null;
  currency: string;
  balance: number;
  isActive: boolean;
  createdAt: string;
  _count: { holdings: number; transactions: number };
}

const ACCOUNT_TYPES = [
  "BROKERAGE",
  "ISA",
  "PENSION",
  "BANK",
  "CRYPTO",
  "OTHER",
] as const;

const typeIcons: Record<string, React.ReactNode> = {
  BROKERAGE: <AccountBalanceIcon />,
  ISA: <SavingsIcon />,
  PENSION: <SavingsIcon />,
  BANK: <CreditCardIcon />,
  CRYPTO: <CryptoIcon />,
  OTHER: <AccountBalanceIcon />,
};

const typeColors: Record<string, string> = {
  BROKERAGE: themeColors.primary,
  ISA: themeColors.secondary,
  PENSION: themeColors.accent,
  BANK: themeColors.success,
  CRYPTO: tokens.color.warning,
  OTHER: tokens.color.textMuted,
};

const emptyForm = {
  name: "",
  type: "BROKERAGE" as string,
  provider: "",
  accountNumber: "",
  currency: "",
  balance: 0,
};

export default function AccountsPage() {
  const router = useRouter();
  const money = useMoney();
  const notice = useNotice();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetchAccounts();
  }, []);

  const fetchAccounts = async () => {
    try {
      const result = await requestJson<{ accounts?: Account[] }>("/api/portfolio/accounts", undefined, "Could not load the accounts");
      setAccounts(result.accounts || []);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.push("/login");
        return;
      }
      notice.fail(error, "Could not load the accounts. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...emptyForm, currency: money.currency });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditingId(account.id);
    setForm({
      name: account.name,
      type: account.type,
      provider: account.provider ?? "",
      accountNumber: account.accountNumber ?? "",
      currency: account.currency,
      balance: Number(account.balance),
    });
    setFormError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
    setFormError(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setFormError(null);
    try {
      await requestJson(
        editingId ? `/api/portfolio/accounts/${editingId}` : "/api/portfolio/accounts",
        jsonInit(editingId ? "PATCH" : "POST", { ...form, currency: form.currency || money.currency }),
        editingId ? "The account was not saved" : "The account was not created",
      );
      setDialogOpen(false);
      await fetchAccounts();
    } catch (error) {
      setFormError(messageOf(error, "The account was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await requestJson(`/api/portfolio/accounts/${deleteTarget.id}`, jsonInit("DELETE"), "The account was not deleted");
      setDeleteTarget(null);
      await fetchAccounts();
    } catch (error) {
      setDeleteError(messageOf(error, "The account was not deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (value: number, currency: string = money.currency) => money.format(Number(value), currency, 2);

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
            }}
          >
            <Box>
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}
              >
                <Link href="/portfolio" style={{ textDecoration: "none" }}>
                  <IconButton size="small" sx={{ color: themeColors.primary }}>
                    <ArrowBackIcon />
                  </IconButton>
                </Link>
                <Typography
                  variant="h4"
                  sx={{
                    color: "text.primary",
                  }}
                >
                  Accounts
                </Typography>
              </Box>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary, ml: 6 }}
              >
                {accounts.length} account{accounts.length !== 1 ? "s" : ""}
              </Typography>
            </Box>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={openCreate}
              sx={{
                background: themeColors.primary,
                color: "text.primary",
                fontWeight: 600,
                "&:hover": { background: themeColors.primary, opacity: 0.9 },
              }}
            >
              Add Account
            </Button>
          </Box>

          {/* Account List */}
          {accounts.length === 0 ? (
            <Box
              sx={{
                textAlign: "center",
                py: 8,
                background: tokens.color.line,
                borderRadius: 3,
                border: `1px solid ${tokens.color.line}`,
              }}
            >
              <AccountBalanceIcon
                sx={{ fontSize: 48, color: themeColors.textSecondary, mb: 2 }}
              />
              <Typography
                variant="h6"
                sx={{ color: themeColors.textSecondary, mb: 1 }}
              >
                No accounts yet
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary, mb: 3 }}
              >
                Add your first investment or pension account to start tracking.
              </Typography>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={openCreate}
                sx={{ borderColor: themeColors.primary, color: themeColors.primary }}
              >
                Add Your First Account
              </Button>
            </Box>
          ) : (
            <Grid container spacing={3}>
              {accounts.map((account) => (
                <Grid
                  key={account.id}
                  size={{
                    xs: 12,
                    md: 6,
                    lg: 4
                  }}>
                  <Box
                    sx={{
                      p: 3,
                      borderRadius: 3,
                      background: tokens.color.line,
                      border: `1px solid ${typeColors[account.type] || themeColors.accent}22`,
                      transition: "background-color 0.2s, border-color 0.2s",
                      "&:hover": {
                        borderColor:
                          typeColors[account.type] || themeColors.primary,
                        transform: "translateY(-2px)",
                      },
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        mb: 2,
                      }}
                    >
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 1.5 }}
                      >
                        <Box
                          sx={{
                            color: typeColors[account.type] || themeColors.primary,
                          }}
                        >
                          {typeIcons[account.type]}
                        </Box>
                        <Box>
                          <Typography
                            variant="subtitle1"
                            sx={{
                              color: themeColors.textPrimary,
                              fontWeight: 600,
                            }}
                          >
                            {account.name}
                          </Typography>
                          {account.provider && (
                            <Typography
                              variant="caption"
                              sx={{ color: themeColors.textSecondary }}
                            >
                              {account.provider}
                            </Typography>
                          )}
                        </Box>
                      </Box>
                      <Box sx={{ display: "flex", flexShrink: 0 }}>
                        <IconButton
                          size="small"
                          aria-label={`Edit ${account.name}`}
                          onClick={() => openEdit(account)}
                          sx={{
                            color: themeColors.textSecondary,
                            "&:hover": { color: themeColors.primary },
                          }}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          aria-label={`Delete ${account.name}`}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(account);
                          }}
                          sx={{
                            color: themeColors.textSecondary,
                            "&:hover": { color: tokens.color.negative },
                          }}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </Box>
                    <Typography
                      variant="h5"
                      sx={{
                        color: themeColors.textPrimary,
                        fontWeight: 600,
                        mb: 1,
                      }}
                    >
                      {formatCurrency(account.balance, account.currency)}
                    </Typography>
                    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                      <Chip
                        label={account.type}
                        size="small"
                        sx={{
                          bgcolor: `${typeColors[account.type]}22`,
                          color: typeColors[account.type],
                          fontSize: "0.7rem",
                        }}
                      />
                      <Chip
                        label={`${account._count.holdings} holdings`}
                        size="small"
                        sx={{
                          bgcolor: tokens.color.line,
                          color: themeColors.textSecondary,
                          fontSize: "0.7rem",
                        }}
                      />
                      <Chip
                        label={account.currency}
                        size="small"
                        sx={{
                          bgcolor: tokens.color.line,
                          color: themeColors.textSecondary,
                          fontSize: "0.7rem",
                        }}
                      />
                    </Box>
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}

          {/* Create Dialog */}
          <Dialog
            open={dialogOpen}
            onClose={closeDialog}
            maxWidth="sm"
            fullWidth
            slotProps={{
              paper: {
                sx: {
                  bgcolor: themeColors.surface,
                  border: `1px solid ${themeColors.accent}`,
                },
              }
            }}
          >
            <DialogTitle sx={{ color: themeColors.primary }}>
              {editingId ? "Edit Account" : "Add Account"}
            </DialogTitle>
            <DialogContent
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 2,
                pt: "16px !important",
              }}
            >
              {formError && (
                <Alert severity="error" role="alert">
                  {formError}
                </Alert>
              )}
              <TextField
                label="Account Name"
                required
                fullWidth
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    color: themeColors.textPrimary,
                  },
                  "& .MuiInputLabel-root": { color: themeColors.textSecondary },
                }}
              />
              <FormControl fullWidth>
                <InputLabel sx={{ color: themeColors.textSecondary }}>
                  Type
                </InputLabel>
                <Select
                  value={form.type}
                  label="Type"
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  sx={{ color: themeColors.textPrimary }}
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="Provider"
                fullWidth
                value={form.provider}
                onChange={(e) => setForm({ ...form, provider: e.target.value })}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    color: themeColors.textPrimary,
                  },
                  "& .MuiInputLabel-root": { color: themeColors.textSecondary },
                }}
              />
              <TextField
                label="Account Number"
                fullWidth
                value={form.accountNumber}
                onChange={(e) =>
                  setForm({ ...form, accountNumber: e.target.value })
                }
                sx={{
                  "& .MuiOutlinedInput-root": {
                    color: themeColors.textPrimary,
                  },
                  "& .MuiInputLabel-root": { color: themeColors.textSecondary },
                }}
              />
              <Box sx={{ display: "flex", gap: 2 }}>
                <FormControl sx={{ width: 120 }}>
                  <InputLabel sx={{ color: themeColors.textSecondary }}>
                    Currency
                  </InputLabel>
                  <Select
                    value={form.currency || money.currency}
                    label="Currency"
                    onChange={(e) =>
                      setForm({ ...form, currency: e.target.value })
                    }
                    sx={{ color: themeColors.textPrimary }}
                  >
                    {[...new Set([form.currency || money.currency, ...DISPLAY_CURRENCIES])].map((c) => (
                      <MenuItem key={c} value={c}>
                        {c}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <TextField
                  label={editingId ? "Balance" : "Initial Balance"}
                  type="number"
                  fullWidth
                  value={form.balance}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      balance: parseFloat(e.target.value) || 0,
                    })
                  }
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      color: themeColors.textPrimary,
                    },
                    "& .MuiInputLabel-root": {
                      color: themeColors.textSecondary,
                    },
                  }}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2 }}>
              <Button
                onClick={closeDialog}
                disabled={saving}
                sx={{ color: themeColors.textSecondary }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={!form.name || saving}
                variant="contained"
                sx={{
                  background: themeColors.primary,
                  color: "text.primary",
                  fontWeight: 600,
                }}
              >
                {saving ? <CircularProgress size={20} /> : editingId ? "Save Account" : "Create Account"}
              </Button>
            </DialogActions>
          </Dialog>

          <ConfirmDelete
            open={deleteTarget !== null}
            title="Delete this account?"
            text={`"${deleteTarget?.name ?? ""}" and all of its holdings will be removed. This cannot be undone.`}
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
