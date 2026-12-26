// =============================================================================
// PENSION - Account Detail Page
// =============================================================================

"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Box,
  Container,
  Typography,
  CircularProgress,
  Button,
  Chip,
  IconButton,
} from "@mui/material";
import {
  ArrowBack as ArrowBackIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AccountBalance as AccountBalanceIcon,
} from "@mui/icons-material";
import { themeColors } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { tokens } from "@/theme/tokens";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { ApiRequestError, requestJson } from "@/lib/client-api";
import { totalsByCurrency, otherCurrencyNote } from "@/lib/display-currency";

interface Holding {
  id: string;
  symbol: string;
  name: string | null;
  quantity: number;
  currency: string;
  averageCost: number;
  currentPrice: number | null;
  totalValue: number;
  unrealizedPnL: number | null;
  unrealizedPnLPercent: number | null;
  assetType: string;
  sector: string | null;
}

interface Account {
  id: string;
  name: string;
  type: string;
  provider: string | null;
  currency: string;
}

interface AccountDetail {
  account: Account;
  holdings: Holding[];
  totalValue: number;
  otherCurrencies: Record<string, number>;
}

/** A holding as the API sends it, before it is shaped for this page. */
interface ApiHolding {
  id: string;
  symbol: string;
  name: string | null;
  quantity: number | string;
  currency: string;
  avgCostBasis: number | string;
  currentPrice: number | string | null;
  currentValue: number | string | null;
  unrealizedPnL: number | string | null;
  unrealizedPnLPercent: number | string | null;
  assetType: string;
  sector: string | null;
}

const asNumber = (v: number | string | null): number | null => (v === null ? null : Number(v));

export default function AccountDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [data, setData] = useState<AccountDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const money = useMoney();
  const notice = useNotice();

  useEffect(() => {
    const fetchAccount = async () => {
      try {
        const [accountData, holdingsData] = await Promise.all([
          requestJson<{ account: Account }>(`/api/portfolio/accounts/${params.id}`, undefined, "Could not load the account"),
          requestJson<{ holdings: ApiHolding[] }>(`/api/portfolio/holdings?accountId=${params.id}`, undefined, "Could not load the holdings of this account").catch((e) => {
            if (e instanceof ApiRequestError && e.status === 401) throw e;
            notice.fail(e, "Could not load the holdings of this account.");
            return { holdings: [] as ApiHolding[] };
          }),
        ]);

        const holdings: Holding[] = holdingsData.holdings.map((h) => {
          const quantity = Number(h.quantity);
          const averageCost = Number(h.avgCostBasis);
          return {
            id: h.id,
            symbol: h.symbol,
            name: h.name,
            quantity,
            currency: h.currency,
            averageCost,
            currentPrice: asNumber(h.currentPrice),
            totalValue: h.currentValue === null ? quantity * averageCost : Number(h.currentValue),
            unrealizedPnL: asNumber(h.unrealizedPnL),
            unrealizedPnLPercent: asNumber(h.unrealizedPnLPercent),
            assetType: h.assetType,
            sector: h.sector,
          };
        });
        const totals = totalsByCurrency(holdings, (h) => h.currency, (h) => h.totalValue);
        const { [accountData.account.currency]: totalValue = 0, ...otherCurrencies } = totals;

        setData({ account: accountData.account, holdings, totalValue, otherCurrencies });
      } catch (e) {
        if (e instanceof ApiRequestError && e.status === 401) {
          router.push("/login");
          return;
        }
        setError(e instanceof ApiRequestError && e.status === 404 ? "Account not found" : "Could not load the account. Reload the page to try again.");
      } finally {
        setLoading(false);
      }
    };

    if (params.id) fetchAccount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, router]);

  const formatCurrency = (value: number, currency: string = data?.account.currency ?? money.currency) => money.format(value, currency, 2);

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

  if (error || !data) {
    return (
      <AppLayout>
        <Box sx={{ py: 4, px: { xs: 2, md: 4 } }}>
          <Container maxWidth={false} disableGutters>
            <Button
              component={Link}
              href="/portfolio"
              startIcon={<ArrowBackIcon />}
              sx={{ color: themeColors.textSecondary, mb: 3 }}
            >
              Back to Portfolio
            </Button>
            <Typography variant="h5" sx={{ color: themeColors.textPrimary }}>
              {error || "Account not found"}
            </Typography>
          </Container>
        </Box>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageNotice message={notice.message} onClose={notice.clear} />
      <Box sx={{ py: 4, px: { xs: 2, md: 4 } }}>
        <Container maxWidth={false} disableGutters>
          {/* Header */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 4 }}>
            <IconButton
              component={Link}
              href="/portfolio"
              sx={{ color: themeColors.textSecondary }}
            >
              <ArrowBackIcon />
            </IconButton>
            <Box sx={{ flex: 1 }}>
              <Typography
                variant="h4"
                sx={{
                  fontWeight: 600,
                  color: "text.primary",
                }}
              >
                {data.account.name}
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textSecondary }}
              >
                {data.account.provider || data.account.type},{" "}
                {data.holdings.length} holdings
              </Typography>
            </Box>
          </Box>

          {/* Summary Card */}
          <Box
            sx={{
              background: tokens.color.surface,
              border: `1px solid ${tokens.color.lineStrong}`,
              borderRadius: tokens.radius.large,
              p: 4,
              mb: 4,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
              <AccountBalanceIcon
                sx={{ color: themeColors.primary, fontSize: 32 }}
              />
              <Typography variant="body2" sx={{ color: themeColors.textMuted }}>
                Total Account Value
              </Typography>
            </Box>
            <Typography
              variant="h3"
              sx={{ fontWeight: 600, color: themeColors.textPrimary }}
            >
              {formatCurrency(data.totalValue)}
            </Typography>
            {otherCurrencyNote(data.otherCurrencies) && (
              <Typography variant="body2" sx={{ color: themeColors.textMuted, mt: 1 }}>
                {otherCurrencyNote(data.otherCurrencies)}
              </Typography>
            )}
          </Box>

          {/* Holdings */}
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
              Holdings
            </Typography>

            {data.holdings.length > 0 ? (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {data.holdings.map((holding) => (
                  <Box
                    key={holding.id}
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      p: 2.5,
                      background: tokens.color.line,
                      border: `1px solid ${tokens.color.line}`,
                      borderRadius: tokens.radius.medium,
                      transition: "background-color 0.2s, border-color 0.2s",
                      "&:hover": { borderColor: tokens.color.lineStrong },
                    }}
                  >
                    <Box>
                      <Typography
                        variant="subtitle1"
                        sx={{ color: themeColors.textPrimary, fontWeight: 600 }}
                      >
                        {holding.symbol}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ color: themeColors.textMuted }}
                      >
                        {holding.name || holding.assetType},{" "}
                        {holding.quantity} shares
                      </Typography>
                    </Box>
                    <Box sx={{ textAlign: "right" }}>
                      <Typography
                        variant="subtitle1"
                        sx={{ color: themeColors.textPrimary, fontWeight: 600 }}
                      >
                        {formatCurrency(holding.totalValue, holding.currency)}
                      </Typography>
                      {holding.unrealizedPnL !== null && (
                        <Chip
                          size="small"
                          icon={
                            holding.unrealizedPnL >= 0 ? (
                              <TrendingUpIcon />
                            ) : (
                              <TrendingDownIcon />
                            )
                          }
                          label={`${formatCurrency(holding.unrealizedPnL ?? 0, holding.currency)} (${holding.unrealizedPnLPercent?.toFixed(1) ?? 0}%)`}
                          sx={{
                            background:
                              holding.unrealizedPnL >= 0
                                ? tokens.color.positiveSoft
                                : tokens.color.negativeSoft,
                            color:
                              holding.unrealizedPnL >= 0
                                ? themeColors.success
                                : themeColors.error,
                            fontSize: "0.7rem",
                          }}
                        />
                      )}
                    </Box>
                  </Box>
                ))}
              </Box>
            ) : (
              <Box sx={{ textAlign: "center", py: 6 }}>
                <Typography sx={{ color: themeColors.textMuted }}>
                  No holdings in this account
                </Typography>
              </Box>
            )}
          </Box>
        </Container>
      </Box>
    </AppLayout>
  );
}
