// =============================================================================
// PENSION - Holdings List Page (C3 Design System)
// =============================================================================

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  Alert,
  Box,
  Button,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Link as MuiLink,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  CircularProgress,
  Chip,
  TextField,
  InputAdornment,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from "@mui/material";
import NextLink from "next/link";
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  Search as SearchIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
} from "@mui/icons-material";
import { themeColors } from "@/lib/theme-constants";
import { tokens } from "@/theme/tokens";
import AppLayout from "@/components/AppLayout";
import { ConfirmDelete, PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { DISPLAY_CURRENCIES } from "@/lib/display-currency";
import { ASSET_TYPES } from "@/lib/holdings";

interface Holding {
  id: string;
  symbol: string;
  name: string;
  assetType: string;
  quantity: number;
  avgCostBasis: number;
  currentPrice: number | null;
  currentValue: number | null;
  unrealizedPnL: number | null;
  unrealizedPnLPercent: number | null;
  currency: string;
  isin: string | null;
  sector: string | null;
  region: string | null;
  account: {
    name: string;
    type: string;
  };
}

interface AccountOption {
  id: string;
  name: string;
  currency: string;
}

const emptyForm = {
  accountId: "",
  symbol: "",
  name: "",
  isin: "",
  assetType: "STOCK",
  quantity: "",
  avgCostBasis: "",
  currency: "",
  currentPrice: "",
  sector: "",
};

const ASSET_LABELS: Record<string, string> = {
  STOCK: "Stock",
  ETF: "ETF",
  BOND: "Bond",
  MUTUAL_FUND: "Mutual fund",
  REIT: "REIT",
  CRYPTO: "Crypto",
  COMMODITY: "Commodity",
  CASH: "Cash",
  OTHER: "Other",
};

type SortField =
  | "symbol"
  | "name"
  | "currentValue"
  | "unrealizedPnL"
  | "unrealizedPnLPercent";
type SortOrder = "asc" | "desc";

function HoldingsPageContent() {
  const router = useRouter();
  const money = useMoney();
  const notice = useNotice();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Holding | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Holding | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [assetTypeFilter, setAssetTypeFilter] = useState("");
  const [sortField, setSortField] = useState<SortField>("currentValue");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  useEffect(() => {
    fetchHoldings();
  }, [assetTypeFilter]);

  useEffect(() => {
    requestJson<{ accounts: AccountOption[] }>("/api/portfolio/accounts", undefined, "Could not load your accounts")
      .then((data) => setAccounts(data.accounts))
      .catch((error) => notice.fail(error, "Could not load your accounts. Adding a holding needs them; reload the page to try again."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchHoldings = async () => {
    try {
      const params = new URLSearchParams();
      if (assetTypeFilter) params.set("assetType", assetTypeFilter);

      const data = await requestJson<{ holdings: Holding[] }>(`/api/portfolio/holdings?${params}`, undefined, "Could not load the holdings");
      setHoldings(data.holdings);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.push("/login");
        return;
      }
      notice.fail(error, "Could not load the holdings. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    const first = accounts[0];
    setEditing(null);
    setForm({ ...emptyForm, accountId: first?.id ?? "", currency: first?.currency ?? money.currency });
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (h: Holding) => {
    setEditing(h);
    setForm({
      accountId: "",
      symbol: h.symbol,
      name: h.name,
      isin: h.isin ?? "",
      assetType: h.assetType,
      quantity: String(Number(h.quantity)),
      avgCostBasis: String(Number(h.avgCostBasis)),
      currency: h.currency,
      currentPrice: h.currentPrice === null ? "" : String(Number(h.currentPrice)),
      sector: h.sector ?? "",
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
    setFormError(null);
    setSaving(true);
    const shared = {
      name: form.name,
      isin: form.isin.trim() || null,
      assetType: form.assetType,
      quantity: parseFloat(form.quantity),
      avgCostBasis: parseFloat(form.avgCostBasis),
      currency: form.currency,
      currentPrice: form.currentPrice.trim() === "" ? null : parseFloat(form.currentPrice),
      sector: form.sector.trim() || null,
    };
    try {
      await requestJson(
        editing ? `/api/portfolio/holdings/${editing.id}` : "/api/portfolio/holdings",
        editing ? jsonInit("PATCH", shared) : jsonInit("POST", { ...shared, accountId: form.accountId, symbol: form.symbol }),
        editing ? "The holding was not saved" : "The holding was not added",
      );
      setDialogOpen(false);
      await fetchHoldings();
    } catch (error) {
      setFormError(messageOf(error, "The holding was not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await requestJson(`/api/portfolio/holdings/${deleteTarget.id}`, jsonInit("DELETE"), "The holding was not deleted");
      setDeleteTarget(null);
      await fetchHoldings();
    } catch (error) {
      setDeleteError(messageOf(error, "The holding was not deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  const filteredHoldings = holdings
    .filter((h) => {
      if (!search) return true;
      const searchLower = search.toLowerCase();
      return (
        h.symbol.toLowerCase().includes(searchLower) ||
        h.name.toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      const aVal = a[sortField] ?? 0;
      const bVal = b[sortField] ?? 0;
      const multiplier = sortOrder === "asc" ? 1 : -1;
      if (typeof aVal === "string") {
        return (aVal as string).localeCompare(bVal as string) * multiplier;
      }
      return ((aVal as number) - (bVal as number)) * multiplier;
    });

  const formatCurrency = (value: number | string | null, currency: string = money.currency) => {
    if (value === null || value === undefined) return "—";
    const num = Number(value);
    return isNaN(num) ? "—" : money.format(num, currency, 2);
  };

  const formatPercent = (value: number | string | null) => {
    if (value === null || value === undefined) return "—";
    const num = Number(value);
    return isNaN(num) ? "—" : `${num >= 0 ? "+" : ""}${num.toFixed(2)}%`;
  };

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: themeColors.background,
        }}
      >
        <CircularProgress sx={{ color: themeColors.primary }} />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", background: themeColors.background, py: 4 }}>
      <Container maxWidth={false} disableGutters>
        <PageNotice message={notice.message} onClose={notice.clear} />

        {/* Header */}
        <Box sx={{ mb: 4, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
          <Box>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 600,
                color: "text.primary",
                mb: 1,
              }}
            >
              Holdings
            </Typography>
            <Typography variant="body2" sx={{ color: themeColors.textSecondary }}>
              {filteredHoldings.length} holdings
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreate}
            disabled={accounts.length === 0}
            sx={{ background: themeColors.primary }}
          >
            Add holding
          </Button>
        </Box>
        {accounts.length === 0 && (
          <Alert severity="info" sx={{ mb: 2 }}>
            A holding belongs to an account. <MuiLink component={NextLink} href="/portfolio/accounts">Add an account</MuiLink> first.
          </Alert>
        )}

        {/* Filters */}
        <Box
          sx={{
            display: "flex",
            gap: 2,
            mb: 3,
            flexWrap: "wrap",
          }}
        >
          <TextField
            placeholder="Search holdings..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            sx={{ minWidth: 250 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ color: themeColors.textMuted }} />
                  </InputAdornment>
                ),
              }
            }}
          />

          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Asset Type</InputLabel>
            <Select
              value={assetTypeFilter}
              onChange={(e) => setAssetTypeFilter(e.target.value)}
              label="Asset Type"
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="STOCK">Stocks</MenuItem>
              <MenuItem value="ETF">ETFs</MenuItem>
              <MenuItem value="BOND">Bonds</MenuItem>
              <MenuItem value="CRYPTO">Crypto</MenuItem>
              <MenuItem value="REIT">REITs</MenuItem>
              <MenuItem value="OTHER">Other</MenuItem>
            </Select>
          </FormControl>
        </Box>

        {/* Holdings Table */}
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
                    <TableSortLabel
                      active={sortField === "symbol"}
                      direction={sortField === "symbol" ? sortOrder : "asc"}
                      onClick={() => handleSort("symbol")}
                      sx={{ color: "inherit" }}
                    >
                      Symbol
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ color: themeColors.textMuted }}>
                    <TableSortLabel
                      active={sortField === "name"}
                      direction={sortField === "name" ? sortOrder : "asc"}
                      onClick={() => handleSort("name")}
                      sx={{ color: "inherit" }}
                    >
                      Name
                    </TableSortLabel>
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: themeColors.textMuted }}
                  >
                    Shares
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: themeColors.textMuted }}
                  >
                    Price
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: themeColors.textMuted }}
                  >
                    <TableSortLabel
                      active={sortField === "currentValue"}
                      direction={
                        sortField === "currentValue" ? sortOrder : "asc"
                      }
                      onClick={() => handleSort("currentValue")}
                      sx={{ color: "inherit" }}
                    >
                      Value
                    </TableSortLabel>
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: themeColors.textMuted }}
                  >
                    <TableSortLabel
                      active={sortField === "unrealizedPnL"}
                      direction={
                        sortField === "unrealizedPnL" ? sortOrder : "asc"
                      }
                      onClick={() => handleSort("unrealizedPnL")}
                      sx={{ color: "inherit" }}
                    >
                      P&L
                    </TableSortLabel>
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ color: themeColors.textMuted }}
                  >
                    <TableSortLabel
                      active={sortField === "unrealizedPnLPercent"}
                      direction={
                        sortField === "unrealizedPnLPercent" ? sortOrder : "asc"
                      }
                      onClick={() => handleSort("unrealizedPnLPercent")}
                      sx={{ color: "inherit" }}
                    >
                      %
                    </TableSortLabel>
                  </TableCell>
                  <TableCell sx={{ color: themeColors.textMuted }}>
                    Account
                  </TableCell>
                  <TableCell align="right" sx={{ color: themeColors.textMuted }}>
                    Actions
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredHoldings.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      sx={{
                        textAlign: "center",
                        py: 6,
                        color: themeColors.textMuted,
                      }}
                    >
                      No holdings found
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredHoldings.map((holding) => (
                    <TableRow
                      key={holding.id}
                      sx={{
                        "&:hover": {
                          background: tokens.color.primarySoft,
                        },
                      }}
                    >
                      <TableCell>
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <Typography
                            sx={{ color: themeColors.primary, fontWeight: 600 }}
                          >
                            {holding.symbol}
                          </Typography>
                          <Chip
                            label={holding.assetType}
                            size="small"
                            sx={{
                              fontSize: "0.65rem",
                              height: 18,
                              background: tokens.color.primarySoft,
                              color: themeColors.secondary,
                            }}
                          />
                        </Box>
                      </TableCell>
                      <TableCell sx={{ color: themeColors.textSecondary }}>
                        {holding.name}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: themeColors.textPrimary }}
                      >
                        {Number(holding.quantity).toLocaleString("en-GB", {
                          maximumFractionDigits: 4,
                        })}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: themeColors.textSecondary }}
                      >
                        {formatCurrency(holding.currentPrice, holding.currency)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{ color: themeColors.textPrimary, fontWeight: 500 }}
                      >
                        {formatCurrency(holding.currentValue, holding.currency)}
                      </TableCell>
                      <TableCell align="right">
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            gap: 0.5,
                          }}
                        >
                          {(holding.unrealizedPnL ?? 0) >= 0 ? (
                            <TrendingUpIcon
                              sx={{ fontSize: 16, color: themeColors.success }}
                            />
                          ) : (
                            <TrendingDownIcon
                              sx={{ fontSize: 16, color: themeColors.error }}
                            />
                          )}
                          <Typography
                            sx={{
                              color:
                                (holding.unrealizedPnL ?? 0) >= 0
                                  ? themeColors.success
                                  : themeColors.error,
                            }}
                          >
                            {formatCurrency(holding.unrealizedPnL, holding.currency)}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          color:
                            (holding.unrealizedPnLPercent ?? 0) >= 0
                              ? themeColors.success
                              : themeColors.error,
                          fontWeight: 500,
                        }}
                      >
                        {formatPercent(holding.unrealizedPnLPercent)}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={holding.account.name}
                          size="small"
                          sx={{
                            background: tokens.color.line,
                            color: themeColors.accent,
                          }}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        <IconButton size="small" aria-label={`Edit ${holding.symbol}`} onClick={() => openEdit(holding)} sx={{ color: themeColors.textMuted }}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          aria-label={`Delete ${holding.symbol}`}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(holding);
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
        </Box>

        <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
          <DialogTitle>{editing ? `Edit ${editing.symbol}` : "Add holding"}</DialogTitle>
          <DialogContent>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
              {formError && (
                <Alert severity="error" role="alert">
                  {formError}
                </Alert>
              )}
              {!editing && (
                <FormControl fullWidth>
                  <InputLabel>Account</InputLabel>
                  <Select
                    value={form.accountId}
                    label="Account"
                    onChange={(e) => {
                      const account = accounts.find((a) => a.id === e.target.value);
                      setForm({ ...form, accountId: e.target.value, currency: account?.currency ?? form.currency });
                    }}
                  >
                    {accounts.map((a) => (
                      <MenuItem key={a.id} value={a.id}>
                        {a.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
              <Box sx={{ display: "flex", gap: 2 }}>
                <TextField label="Symbol" value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })} disabled={!!editing} helperText={editing ? "The symbol cannot be changed" : undefined} fullWidth />
                <TextField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} fullWidth />
              </Box>
              <Box sx={{ display: "flex", gap: 2 }}>
                <FormControl fullWidth>
                  <InputLabel>Type</InputLabel>
                  <Select value={form.assetType} label="Type" onChange={(e) => setForm({ ...form, assetType: e.target.value })}>
                    {ASSET_TYPES.map((t) => (
                      <MenuItem key={t} value={t}>
                        {ASSET_LABELS[t]}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Currency</InputLabel>
                  <Select value={form.currency || money.currency} label="Currency" onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                    {[...new Set([form.currency || money.currency, ...DISPLAY_CURRENCIES])].map((c) => (
                      <MenuItem key={c} value={c}>
                        {c}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
              <Box sx={{ display: "flex", gap: 2 }}>
                <TextField label="Shares" type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} fullWidth />
                <TextField
                  label="Average cost per share"
                  type="number"
                  value={form.avgCostBasis}
                  onChange={(e) => setForm({ ...form, avgCostBasis: e.target.value })}
                  slotProps={{ input: { startAdornment: money.symbolOf(form.currency || money.currency) } }}
                  fullWidth
                />
              </Box>
              <TextField
                label="Current price per share (optional)"
                type="number"
                value={form.currentPrice}
                onChange={(e) => setForm({ ...form, currentPrice: e.target.value })}
                helperText="Leave empty to value the holding at its cost"
                slotProps={{ input: { startAdornment: money.symbolOf(form.currency || money.currency) } }}
                fullWidth
              />
              <Box sx={{ display: "flex", gap: 2 }}>
                <TextField label="ISIN (optional)" value={form.isin} onChange={(e) => setForm({ ...form, isin: e.target.value })} fullWidth />
                <TextField label="Sector (optional)" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} fullWidth />
              </Box>
            </Box>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={closeDialog} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={saving || !form.name || !form.quantity || form.avgCostBasis === "" || (!editing && (!form.symbol || !form.accountId))}
              sx={{ background: themeColors.primary }}
            >
              {saving ? "Saving..." : editing ? "Save holding" : "Add holding"}
            </Button>
          </DialogActions>
        </Dialog>

        <ConfirmDelete
          open={deleteTarget !== null}
          title="Delete this holding?"
          text={`${deleteTarget?.symbol ?? ""} (${deleteTarget?.name ?? ""}) will be removed from ${deleteTarget?.account.name ?? "its account"}. This cannot be undone.`}
          busy={deleting}
          error={deleteError}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
        />
      </Container>
    </Box>
  );
}

export default function HoldingsPage() {
  return (
    <AppLayout>
      <HoldingsPageContent />
    </AppLayout>
  );
}
