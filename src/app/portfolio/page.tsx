// =============================================================================
// PENSION - Portfolio Overview Page (C3 Design System)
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
  CircularProgress,
  Button,
  Chip,
  LinearProgress,
} from "@mui/material";
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AccountBalance as AccountBalanceIcon,
  Sync as SyncIcon,
  Add as AddIcon,
  Upload as UploadIcon,
} from "@mui/icons-material";
import {
  DynamicPieChart as PieChart,
  DynamicPie as Pie,
  DynamicCell as Cell,
  DynamicResponsiveContainer as ResponsiveContainer,
  DynamicTooltip as Tooltip,
} from "@/components/Charts";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { tokens } from "@/theme/tokens";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, jsonInit, requestJson } from "@/lib/client-api";
import { otherCurrencyNote } from "@/lib/display-currency";

interface PortfolioSummary {
  currency: string;
  otherCurrencies: Record<string, number>;
  totalValue: number;
  totalCost: number;
  totalUnrealizedPnL: number;
  totalUnrealizedPnLPercent: number;
  accountCount: number;
  holdingCount: number;
}

interface AccountSummary {
  id: string;
  name: string;
  type: string;
  provider: string | null;
  currency: string;
  holdingCount: number;
  totalValue: number;
  otherCurrencies: Record<string, number>;
}

interface AllocationItem {
  type?: string;
  sector?: string;
  value: number;
  percentage: number;
}

interface PortfolioData {
  summary: PortfolioSummary;
  accounts: AccountSummary[];
  assetAllocation: AllocationItem[];
  sectorAllocation: AllocationItem[];
}

const CHART_COLORS = [
  themeColors.primary,
  themeColors.secondary,
  themeColors.accent,
  themeColors.success,
  tokens.color.warning,
  tokens.color.chart[4],
  tokens.color.accent,
  tokens.color.positive,
];

export default function PortfolioPage() {
  const router = useRouter();
  const [data, setData] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const money = useMoney();
  const notice = useNotice();

  useEffect(() => {
    fetchPortfolio();
  }, []);

  const fetchPortfolio = async () => {
    try {
      const result = await requestJson<{ data: PortfolioData }>("/api/portfolio", undefined, "Could not load the portfolio");
      setData(result.data);
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        router.push("/login");
        return;
      }
      notice.fail(error, "Could not load the portfolio. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const result = await requestJson<{ message?: string }>("/api/portfolio/sync", jsonInit("POST"), "Prices were not updated");
      setSyncMessage(result.message ?? "Prices updated.");
      await fetchPortfolio();
    } catch (error) {
      notice.fail(error, "Prices were not updated. Try again.");
    } finally {
      setSyncing(false);
    }
  };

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

  const formatCurrency = (value: number, currency: string = data?.summary.currency ?? money.currency) => money.format(value, currency, 2);

  const formatPercent = (value: number) =>
    `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;

  return (
    <AppLayout>
      <Box sx={{ py: 4, px: { xs: 2, md: 4 } }}>
        <Container maxWidth={false} disableGutters>
          <PageNotice message={notice.message} onClose={notice.clear} />
          {syncMessage && (
            <Alert severity="success" onClose={() => setSyncMessage(null)} sx={{ mb: 2 }}>
              {syncMessage}
            </Alert>
          )}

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
                Portfolio
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                {data?.summary.holdingCount || 0} holdings across{" "}
                {data?.summary.accountCount || 0} accounts
              </Typography>
            </Box>

            <Box sx={{ display: "flex", gap: 2 }}>
              <Button
                variant="outlined"
                startIcon={
                  syncing ? <CircularProgress size={16} /> : <SyncIcon />
                }
                onClick={handleSync}
                disabled={syncing}
                sx={{
                  borderColor: tokens.color.lineStrong,
                  color: themeColors.textSecondary,
                  "&:hover": {
                    borderColor: themeColors.primary,
                    background: tokens.color.primarySoft,
                  },
                }}
              >
                Sync Prices
              </Button>
              <Button
                component={Link}
                href="/portfolio/accounts"
                variant="outlined"
                startIcon={<UploadIcon />}
                sx={{
                  borderColor: tokens.color.lineStrong,
                  color: themeColors.textSecondary,
                  "&:hover": {
                    borderColor: themeColors.accent,
                    background: tokens.color.line,
                  },
                }}
              >
                Accounts
              </Button>
              <Button
                component={Link}
                href="/portfolio/accounts"
                variant="contained"
                startIcon={<AddIcon />}
                sx={{
                  background: themeColors.primary,
                }}
              >
                Add Account
              </Button>
            </Box>
          </Box>

          {/* Portfolio Value Card */}
          <Box
            sx={{
              background: tokens.color.surface,
              border: `1px solid ${tokens.color.lineStrong}`,
              borderRadius: tokens.radius.large,
              p: 4,
              mb: 4,
            }}
          >
            <Grid container spacing={4}>
              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textMuted, mb: 1 }}
                >
                  Total Portfolio Value
                </Typography>
                <Typography
                  variant="h3"
                  sx={{
                    fontWeight: 600,
                    color: themeColors.textPrimary,
                    mb: 2,
                  }}
                >
                  {formatCurrency(data?.summary.totalValue || 0)}
                </Typography>
                {otherCurrencyNote(data?.summary.otherCurrencies) && (
                  <Typography variant="body2" sx={{ color: themeColors.textMuted, mb: 2 }}>
                    {otherCurrencyNote(data?.summary.otherCurrencies)}
                  </Typography>
                )}

                <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <Chip
                    icon={
                      (data?.summary.totalUnrealizedPnL || 0) >= 0 ? (
                        <TrendingUpIcon />
                      ) : (
                        <TrendingDownIcon />
                      )
                    }
                    label={formatCurrency(
                      data?.summary.totalUnrealizedPnL || 0,
                    )}
                    sx={{
                      background:
                        (data?.summary.totalUnrealizedPnL || 0) >= 0
                          ? tokens.color.positiveSoft
                          : tokens.color.negativeSoft,
                      color:
                        (data?.summary.totalUnrealizedPnL || 0) >= 0
                          ? themeColors.success
                          : themeColors.error,
                      fontWeight: 600,
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color:
                        (data?.summary.totalUnrealizedPnLPercent || 0) >= 0
                          ? themeColors.success
                          : themeColors.error,
                      fontWeight: 500,
                    }}
                  >
                    {formatPercent(
                      data?.summary.totalUnrealizedPnLPercent || 0,
                    )}
                  </Typography>
                </Box>
              </Grid>

              <Grid
                size={{
                  xs: 12,
                  md: 6
                }}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textMuted, mb: 1 }}
                >
                  Cost Basis
                </Typography>
                <Typography
                  variant="h5"
                  sx={{ color: themeColors.textSecondary, mb: 2 }}
                >
                  {formatCurrency(data?.summary.totalCost || 0)}
                </Typography>

                <LinearProgress
                  variant="determinate"
                  value={Math.min(
                    100,
                    ((data?.summary.totalValue || 0) /
                      (data?.summary.totalCost || 1)) *
                      100,
                  )}
                  sx={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: tokens.color.surfaceRaised,
                    "& .MuiLinearProgress-bar": {
                      background: themeColors.primary,
                      borderRadius: 4,
                    },
                  }}
                />
              </Grid>
            </Grid>
          </Box>

          {/* Charts Grid */}
          <Grid container spacing={3} sx={{ mb: 4 }}>
            {/* Asset Allocation */}
            <Grid
              size={{
                xs: 12,
                md: 6
              }}>
              <Box
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${tokens.color.line}`,
                  borderRadius: tokens.radius.large,
                  p: 3,
                  height: "100%",
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ color: themeColors.textPrimary, mb: 2 }}
                >
                  Asset Allocation
                </Typography>

                {data?.assetAllocation && data.assetAllocation.length > 0 ? (
                  <Box sx={{ height: 250 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.assetAllocation}
                          dataKey="percentage"
                          nameKey="type"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                        >
                          {data.assetAllocation.map((_, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={CHART_COLORS[index % CHART_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            background: themeColors.surfaceRaised,
                            border: `1px solid ${themeColors.primary}`,
                            borderRadius: 8,
                          }}
                          formatter={(value: number) => `${value.toFixed(1)}%`}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                ) : (
                  <Box
                    sx={{
                      height: 250,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Typography sx={{ color: themeColors.textMuted }}>
                      No holdings yet. Add them under Holdings.
                    </Typography>
                  </Box>
                )}

                {/* Legend */}
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 2 }}>
                  {data?.assetAllocation?.map((item, index) => (
                    <Chip
                      key={item.type}
                      size="small"
                      label={`${item.type}: ${item.percentage.toFixed(1)}%`}
                      sx={{
                        background: `${CHART_COLORS[index % CHART_COLORS.length]}20`,
                        color: CHART_COLORS[index % CHART_COLORS.length],
                        fontSize: "0.75rem",
                      }}
                    />
                  ))}
                </Box>
              </Box>
            </Grid>

            {/* Sector Allocation */}
            <Grid
              size={{
                xs: 12,
                md: 6
              }}>
              <Box
                sx={{
                  background: tokens.color.surface,
                  border: `1px solid ${tokens.color.line}`,
                  borderRadius: tokens.radius.large,
                  p: 3,
                  height: "100%",
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ color: themeColors.textPrimary, mb: 2 }}
                >
                  Sector Allocation
                </Typography>

                {data?.sectorAllocation && data.sectorAllocation.length > 0 ? (
                  <Box sx={{ height: 250 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.sectorAllocation}
                          dataKey="percentage"
                          nameKey="sector"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                        >
                          {data.sectorAllocation.map((_, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={CHART_COLORS[index % CHART_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            background: themeColors.surfaceRaised,
                            border: `1px solid ${themeColors.primary}`,
                            borderRadius: 8,
                          }}
                          formatter={(value: number) => `${value.toFixed(1)}%`}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                ) : (
                  <Box
                    sx={{
                      height: 250,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Typography sx={{ color: themeColors.textMuted }}>
                      No sector data
                    </Typography>
                  </Box>
                )}

                {/* Legend */}
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 2 }}>
                  {data?.sectorAllocation?.map((item, index) => (
                    <Chip
                      key={item.sector}
                      size="small"
                      label={`${item.sector}: ${item.percentage.toFixed(1)}%`}
                      sx={{
                        background: `${CHART_COLORS[index % CHART_COLORS.length]}20`,
                        color: CHART_COLORS[index % CHART_COLORS.length],
                        fontSize: "0.75rem",
                      }}
                    />
                  ))}
                </Box>
              </Box>
            </Grid>
          </Grid>

          {/* Accounts List */}
          <Box
            sx={{
              background: tokens.color.surface,
              border: `1px solid ${tokens.color.line}`,
              borderRadius: tokens.radius.large,
              p: 3,
            }}
          >
            <Typography
              variant="h6"
              sx={{ color: themeColors.textPrimary, mb: 3 }}
            >
              Accounts
            </Typography>

            {data?.accounts && data.accounts.length > 0 ? (
              <Grid container spacing={2}>
                {data.accounts.map((account) => (
                  <Grid
                    key={account.id}
                    size={{
                      xs: 12,
                      md: 6,
                      lg: 4
                    }}>
                    <Box
                      sx={{
                        display: "block",
                        background: tokens.color.line,
                        border: `1px solid ${tokens.color.line}`,
                        borderRadius: tokens.radius.medium,
                        p: 2.5,
                        transition: "background-color 0.2s, border-color 0.2s",
                        "&:hover": {
                          borderColor: tokens.color.lineStrong,
                          transform: "translateY(-2px)",
                        },
                      }}
                    >
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 2,
                          mb: 2,
                        }}
                      >
                        <Box
                          sx={{
                            p: 1,
                            borderRadius: tokens.radius.small,
                            background: tokens.color.primarySoft,
                          }}
                        >
                          <AccountBalanceIcon
                            sx={{ color: themeColors.primary }}
                          />
                        </Box>
                        <Box sx={{ flex: 1 }}>
                          <Typography
                            variant="subtitle1"
                            sx={{
                              color: themeColors.textPrimary,
                              fontWeight: 600,
                            }}
                          >
                            {account.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            {account.provider || account.type}
                          </Typography>
                        </Box>
                      </Box>

                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-end",
                        }}
                      >
                        <Box>
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            Total Value
                          </Typography>
                          <Typography
                            variant="h6"
                            sx={{ color: themeColors.textPrimary }}
                          >
                            {formatCurrency(account.totalValue, account.currency)}
                          </Typography>
                          {otherCurrencyNote(account.otherCurrencies) && (
                            <Typography variant="caption" sx={{ color: themeColors.textMuted, display: "block" }}>
                              {otherCurrencyNote(account.otherCurrencies)}
                            </Typography>
                          )}
                        </Box>
                        <Chip
                          size="small"
                          label={`${account.holdingCount} holdings`}
                          sx={{
                            background: tokens.color.line,
                            color: themeColors.accent,
                          }}
                        />
                      </Box>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            ) : (
              <Box
                sx={{
                  textAlign: "center",
                  py: 6,
                }}
              >
                <AccountBalanceIcon
                  sx={{ fontSize: 48, color: themeColors.textMuted, mb: 2 }}
                />
                <Typography sx={{ color: themeColors.textSecondary, mb: 2 }}>
                  No accounts yet. Add one to start.
                </Typography>
                <Button
                  component={Link}
                  href="/portfolio/accounts"
                  variant="contained"
                  startIcon={<AddIcon />}
                  sx={{ background: themeColors.primary }}
                >
                  Add Your First Account
                </Button>
              </Box>
            )}
          </Box>
        </Container>
      </Box>
    </AppLayout>
  );
}
