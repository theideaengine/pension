// =============================================================================
// PENSION - Monte Carlo Simulation Page
// =============================================================================
// Run Monte Carlo simulations for retirement scenarios
// =============================================================================

"use client";

import { useState, useEffect, useRef } from "react";
import {
  Box,
  Typography,
  Card,
  CardContent,
  Grid,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Alert,
  Chip,
  LinearProgress,
  Tooltip,
} from "@mui/material";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
  Legend,
  ReferenceLine,
} from "recharts";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import WarningIcon from "@mui/icons-material/Warning";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { themeColors, cardSurface } from "@/lib/theme-constants";
import AppLayout from "@/components/AppLayout";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, messageOf, requestJson } from "@/lib/client-api";
import { tokens } from "@/theme/tokens";

interface Scenario {
  id: string;
  name: string;
  isBaseline: boolean;
  successRate: number | null;
  medianEndingValue: number | null;
}

interface SimulationResult {
  successRate: number;
  failureRate: number;
  percentiles: {
    p5: number;
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
    p95: number;
  };
  mean: number;
  standardDeviation: number;
  withdrawalRateAtRetirement: number;
  seed: number;
  yearlyProjections: Array<{
    year: number;
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  }>;
}

export default function MonteCarloPage() {
  const money = useMoney();
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [selectedScenario, setSelectedScenario] = useState<string>("");
  const [numSimulations, setNumSimulations] = useState(10000);
  const [ages, setAges] = useState({ current: 0, retire: 0 });
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [executionTime, setExecutionTime] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    fetchScenarios();
  }, []);

  const fetchScenarios = async () => {
    try {
      const data = await requestJson<{ scenarios: Scenario[] }>("/api/scenarios", undefined, "Could not load the scenarios");
      setScenarios(data.scenarios);
      setLoadError(null);
      // The baseline first; a refresh after a run keeps what is selected.
      const pick = data.scenarios.find((s: Scenario) => s.isBaseline) ?? data.scenarios[0];
      if (pick) setSelectedScenario((current) => current || pick.id);
    } catch (err) {
      setLoadError(messageOf(err, "Could not load the scenarios. Reload the page to try again."));
    } finally {
      setLoading(false);
    }
  };

  const latest = useRef(0);
  const runSimulation = async () => {
    if (!selectedScenario) return;
    const run = ++latest.current;

    // The last result stays on the page until the new one is there, so nothing jumps.
    setRunning(true);
    setError(null);

    try {
      const data = await requestJson<{ result: SimulationResult; currentAge: number; retirementAge: number; executionTimeMs: number }>(
        "/api/monte-carlo",
        jsonInit("POST", { scenarioId: selectedScenario, numSimulations }),
        "The simulation did not run",
      );
      if (run !== latest.current) return; // another choice was made meanwhile
      setAges({ current: data.currentAge, retire: data.retirementAge });
      setResult(data.result);
      setExecutionTime(data.executionTimeMs);
      // Refresh scenarios to get updated success rate
      fetchScenarios();
    } catch (err) {
      if (run !== latest.current) return;
      setResult(null);
      setError(messageOf(err, "The simulation did not run. Try again."));
    } finally {
      if (run === latest.current) setRunning(false);
    }
  };

  // Runs when the page opens and whenever the scenario or the number of runs changes, so the result always belongs to the choice above it.
  useEffect(() => {
    if (selectedScenario) void runSimulation();
  }, [selectedScenario, numSimulations]); // eslint-disable-line react-hooks/exhaustive-deps

  const formatCurrency = (value: number) => money.format(value, money.currency, 0);

  const getSuccessColor = (rate: number) => {
    if (rate >= 90) return themeColors.success;
    if (rate >= 75) return themeColors.warning;
    return themeColors.error;
  };

  const getSuccessIcon = (rate: number) => {
    if (rate >= 90) return <CheckCircleIcon />;
    if (rate >= 75) return <WarningIcon />;
    return <WarningIcon />;
  };

  return (
    <AppLayout>
      {loadError && (
        <p role="alert" className="note note-error">
          {loadError}
        </p>
      )}
      <Box sx={{ p: 3 }}>
        {/* Header */}
        <Box sx={{ mb: 4 }}>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 600,
              color: "text.primary",
              mb: 1,
            }}
          >
            Monte Carlo Simulation
          </Typography>
          <Typography variant="body2" sx={{ color: themeColors.textSecondary }}>
            Runs thousands of possible market paths for your scenario. All amounts are in today&apos;s money: inflation is taken out, so they compare with what you spend now. Same inputs and seed always give the same result{result ? ` (seed ${result.seed})` : ""}. An estimate, not a forecast. Saving and spending happen at the end of each year, so the success rate is a little optimistic. A path that runs out of money stays at zero; success means money is left at the end of the plan.
          </Typography>
        </Box>

        {/* Controls */}
        <Card sx={{ ...cardSurface, mb: 3 }}>
          <CardContent>
            <Grid container spacing={3} sx={{ alignItems: "center" }}>
              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Scenario</InputLabel>
                  <Select
                    value={selectedScenario}
                    onChange={(e) => setSelectedScenario(e.target.value)}
                    label="Scenario"
                  >
                    {scenarios.map((scenario) => (
                      <MenuItem key={scenario.id} value={scenario.id}>
                        {scenario.name}
                        {scenario.isBaseline && (
                          <Chip
                            label="Baseline"
                            size="small"
                            sx={{ ml: 1, height: 20, bgcolor: tokens.color.lineStrong, color: themeColors.primary }}
                          />
                        )}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid
                size={{
                  xs: 12,
                  md: 3
                }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Simulations</InputLabel>
                  <Select
                    value={numSimulations}
                    onChange={(e) => setNumSimulations(Number(e.target.value))}
                    label="Simulations"
                  >
                    <MenuItem value={1000}>1,000 (Fast)</MenuItem>
                    <MenuItem value={5000}>5,000 (Medium)</MenuItem>
                    <MenuItem value={10000}>10,000 (Standard)</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid
                size={{
                  xs: 12,
                  md: 3
                }}>
                <Button
                  variant="contained"
                  fullWidth
                  onClick={runSimulation}
                  disabled={!selectedScenario || running}
                  startIcon={
                    running ? <CircularProgress size={20} /> : <PlayArrowIcon />
                  }
                  sx={{
                    background: themeColors.primary,
                    height: 40,
                  }}
                >
                  {running ? "Running..." : "Run Simulation"}
                </Button>
              </Grid>
              <Grid
                size={{
                  xs: 12,
                  md: 2
                }}>
                {executionTime && (
                  <Typography
                    variant="caption"
                    sx={{ color: themeColors.textMuted }}
                  >
                    Completed in {executionTime}ms
                  </Typography>
                )}
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        {loading && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {result && (
          <>
            {/* Success Rate */}
            <Grid container spacing={3} sx={{ mb: 3 }}>
              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <Card sx={{ ...cardSurface }}>
                  <CardContent>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 2,
                      }}
                    >
                      <Box sx={{ color: getSuccessColor(result.successRate) }}>
                        {getSuccessIcon(result.successRate)}
                      </Box>
                      <Typography
                        variant="h6"
                        sx={{ color: themeColors.textPrimary }}
                      >
                        Success Rate
                      </Typography>
                    </Box>
                    <Typography
                      variant="h3"
                      sx={{
                        fontWeight: 600,
                        color: getSuccessColor(result.successRate),
                      }}
                    >
                      {result.successRate.toFixed(1)}%
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={result.successRate}
                      sx={{
                        mt: 2,
                        height: 8,
                        borderRadius: 4,
                        bgcolor: tokens.color.line,
                        "& .MuiLinearProgress-bar": {
                          bgcolor: getSuccessColor(result.successRate),
                          borderRadius: 4,
                        },
                      }}
                    />
                    <Typography
                      variant="caption"
                      sx={{ color: themeColors.textMuted, mt: 1 }}
                    >
                      {result.failureRate.toFixed(1)}% chance of running out of
                      money
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <Card sx={{ ...cardSurface }}>
                  <CardContent>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 2,
                      }}
                    >
                      <TrendingUpIcon sx={{ color: themeColors.primary }} />
                      <Typography
                        variant="h6"
                        sx={{ color: themeColors.textPrimary }}
                      >
                        Median Ending Value
                      </Typography>
                    </Box>
                    <Typography
                      variant="h3"
                      sx={{ fontWeight: 600, color: themeColors.primary }}
                    >
                      {formatCurrency(result.percentiles.p50)}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: themeColors.textMuted }}
                    >
                      50th percentile outcome
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid
                size={{
                  xs: 12,
                  md: 4
                }}>
                <Card sx={{ ...cardSurface }}>
                  <CardContent>
                    <Typography
                      variant="h6"
                      sx={{ color: themeColors.textPrimary, mb: 2 }}
                    >
                      Withdrawal rate at retirement
                    </Typography>
                    <Typography
                      variant="h3"
                      sx={{ fontWeight: 600, color: themeColors.secondary }}
                    >
                      {result.withdrawalRateAtRetirement.toFixed(2)}%
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: themeColors.textMuted }}
                    >
                      Yearly need not covered by a state pension, divided by the median portfolio at retirement
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            {/* Percentiles */}
            <Card sx={{ ...cardSurface, mb: 3 }}>
              <CardContent>
                <Typography
                  variant="h6"
                  sx={{ color: themeColors.textPrimary, mb: 3 }}
                >
                  Outcome Distribution
                </Typography>
                <Grid container spacing={2}>
                  {[
                    {
                      label: "5th",
                      value: result.percentiles.p5,
                      desc: "Worst case",
                    },
                    {
                      label: "10th",
                      value: result.percentiles.p10,
                      desc: "Poor outcome",
                    },
                    {
                      label: "25th",
                      value: result.percentiles.p25,
                      desc: "Below average",
                    },
                    {
                      label: "50th",
                      value: result.percentiles.p50,
                      desc: "Median",
                    },
                    {
                      label: "75th",
                      value: result.percentiles.p75,
                      desc: "Above average",
                    },
                    {
                      label: "90th",
                      value: result.percentiles.p90,
                      desc: "Good outcome",
                    },
                    {
                      label: "95th",
                      value: result.percentiles.p95,
                      desc: "Best case",
                    },
                  ].map((item) => (
                    <Grid
                      key={item.label}
                      size={{
                        xs: 6,
                        sm: 4,
                        md: "grow"
                      }}>
                      <Tooltip title={item.desc}>
                        <Box
                          sx={{
                            p: 2,
                            borderRadius: 2,
                            bgcolor: tokens.color.line,
                            textAlign: "center",
                          }}
                        >
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textMuted }}
                          >
                            {item.label} Percentile
                          </Typography>
                          <Typography
                            variant="h6"
                            sx={{
                              fontWeight: 600,
                              color: themeColors.textPrimary,
                            }}
                          >
                            {formatCurrency(item.value)}
                          </Typography>
                        </Box>
                      </Tooltip>
                    </Grid>
                  ))}
                </Grid>
              </CardContent>
            </Card>

            {/* Projection Chart */}
            <Card sx={{ ...cardSurface }}>
              <CardContent>
                <Typography
                  variant="h6"
                  sx={{ color: themeColors.textPrimary, mb: 3 }}
                >
                  Your savings by age
                </Typography>
                <Box sx={{ height: 400 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.yearlyProjections.map((p) => ({ ...p, age: ages.current + p.year }))}>
                      <defs>
                        <linearGradient
                          id="colorRange"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor={themeColors.secondary}
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="95%"
                            stopColor={themeColors.secondary}
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={tokens.color.line}
                      />
                      <XAxis
                        dataKey="age"
                        type="number"
                        domain={["dataMin", "dataMax"]}
                        ticks={result.yearlyProjections.map((p) => ages.current + p.year).filter((a, i, all) => i === 0 || i === all.length - 1 || (a % 5 === 0 && i > 1 && all.length - 1 - i > 1))}
                        stroke={themeColors.textMuted}
                        tick={{ fill: themeColors.textMuted }}
                      />
                      <YAxis
                        stroke={themeColors.textMuted}
                        tick={{ fill: themeColors.textMuted }}
                        tickFormatter={(value) =>
                          value >= 1000000 ? `${money.symbol}${(value / 1000000).toFixed(1)}M` : `${money.symbol}${Math.round(value / 1000)}k`
                        }
                      />
                      <RechartsTooltip
                        contentStyle={{
                          backgroundColor: themeColors.surface,
                          border: `1px solid ${themeColors.secondary}`,
                          borderRadius: 8,
                        }}
                        formatter={(value: number) => formatCurrency(value)}
                        labelFormatter={(age) => `Age ${age}`}
                      />
                      <Legend />
                      <ReferenceLine
                        x={ages.retire}
                        stroke={themeColors.textMuted}
                        strokeDasharray="4 4"
                        label={{ value: `Retire at ${ages.retire}`, position: "insideTopLeft", fill: themeColors.textMuted }}
                      />
                      <Area
                        type="monotone"
                        dataKey="p90"
                        stroke={themeColors.success}
                        fill="url(#colorRange)"
                        name="90th Percentile"
                      />
                      <Area
                        type="monotone"
                        fill="none"
                        dataKey="p75"
                        stroke={themeColors.accent}
                        strokeDasharray="5 5"
                        dot={false}
                        name="75th Percentile"
                      />
                      <Area
                        type="monotone"
                        fill="none"
                        dataKey="p50"
                        stroke={themeColors.primary}
                        strokeWidth={3}
                        dot={false}
                        name="Median"
                      />
                      <Area
                        type="monotone"
                        fill="none"
                        dataKey="p25"
                        stroke={themeColors.warning}
                        strokeDasharray="5 5"
                        dot={false}
                        name="25th Percentile"
                      />
                      <Area
                        type="monotone"
                        fill="none"
                        dataKey="p10"
                        stroke={themeColors.error}
                        strokeDasharray="3 3"
                        dot={false}
                        name="10th Percentile"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </>
        )}

        {!result && !loading && scenarios.length === 0 && (
          <Card sx={{ ...cardSurface }}>
            <CardContent sx={{ textAlign: "center", py: 6 }}>
              <Typography
                variant="h6"
                sx={{ color: themeColors.textSecondary, mb: 2 }}
              >
                No Scenarios Found
              </Typography>
              <Typography
                variant="body2"
                sx={{ color: themeColors.textMuted, mb: 3 }}
              >
                Create a retirement scenario first to run the projection
                simulations
              </Typography>
              <Button
                variant="contained"
                href="/scenarios"
                sx={{ background: themeColors.primary }}
              >
                Create Scenario
              </Button>
            </CardContent>
          </Card>
        )}
      </Box>
    </AppLayout>
  );
}
