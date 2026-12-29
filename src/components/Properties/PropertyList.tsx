"use client";

// =============================================================================
// PropertyList Component - Display and manage properties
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
  Grid,
  Avatar,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import HomeIcon from "@mui/icons-material/Home";
import ApartmentIcon from "@mui/icons-material/Apartment";
import BusinessIcon from "@mui/icons-material/Business";
import LandscapeIcon from "@mui/icons-material/Landscape";
import { themeColors } from "@/lib/theme-constants";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { jsonInit, requestJson } from "@/lib/client-api";
import { otherCurrencyNote } from "@/lib/display-currency";
import { PropertyForm } from "./PropertyForm";
import { MortgageDetails } from "./MortgageDetails";

interface Mortgage {
  id: string;
  lender: string;
  loanNumber: string | null;
  loanType: string;
  originalAmount: number;
  currentBalance: number;
  monthlyPayment: number;
  interestRate: number;
  isFixedRate: boolean;
  termMonths: number;
  remainingMonths: number;
  startDate: string;
  endDate: string;
  status: string;
}

interface Property {
  id: string;
  name: string;
  propertyType: string;
  address: string | null;
  city: string | null;
  country: string;
  purchasePrice: number;
  currentValue: number;
  purchaseDate: string;
  ownershipPercent: number;
  rentalIncome: number | null;
  monthlyExpenses: number | null;
  isRental: boolean;
  isPrimaryResidence: boolean;
  isVacationHome: boolean;
  status: string;
  currency: string;
  mortgageBalance: number;
  equity: number;
  mortgages: Mortgage[];
}

interface Summary {
  currency: string;
  otherCurrencies: Record<string, number>;
  totalProperties: number;
  totalValue: number;
  totalMortgageBalance: number;
  totalEquity: number;
  wholeValue: number;
  wholeEquity: number;
  monthlyRentalIncome: number;
  monthlyExpenses: number;
  netMonthlyIncome: number;
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  HOUSE: <HomeIcon />,
  APARTMENT: <ApartmentIcon />,
  CONDO: <ApartmentIcon />,
  TOWNHOUSE: <HomeIcon />,
  COMMERCIAL: <BusinessIcon />,
  LAND: <LandscapeIcon />,
  OTHER: <HomeIcon />,
};

const TYPE_LABELS: Record<string, string> = {
  HOUSE: "House",
  APARTMENT: "Apartment",
  CONDO: "Condo",
  TOWNHOUSE: "Townhouse",
  DUPLEX: "Duplex",
  MULTI_FAMILY: "Multi-Family",
  COMMERCIAL: "Commercial",
  LAND: "Land",
  OTHER: "Other",
};

export function PropertyList() {
  const money = useMoney();
  const notice = useNotice();
  const [properties, setProperties] = useState<Property[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [mortgageDialogOpen, setMortgageDialogOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(
    null,
  );

  const fetchProperties = useCallback(async () => {
    try {
      const data = await requestJson<{ properties: Property[]; summary: Summary }>("/api/properties", undefined, "Could not load the properties");
      setProperties(data.properties);
      setSummary(data.summary);
    } catch (error) {
      notice.fail(error, "Could not load the properties. Reload the page to try again.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  const handleDelete = async (id: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this property? This will also delete all associated mortgages.",
      )
    )
      return;

    try {
      await requestJson(`/api/properties/${id}`, jsonInit("DELETE"), "The property was not deleted");
      fetchProperties();
    } catch (error) {
      notice.fail(error, "The property was not deleted. Try again.");
    }
  };

  const handleFormClose = () => {
    setFormOpen(false);
    setEditingProperty(null);
  };

  const handleFormSuccess = () => {
    handleFormClose();
    fetchProperties();
  };

  const handleEdit = (property: Property) => {
    setEditingProperty(property);
    setFormOpen(true);
  };

  const handleViewMortgages = (property: Property) => {
    setSelectedProperty(property);
    setMortgageDialogOpen(true);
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
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 3,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
              <HomeIcon sx={{ color: themeColors.primary, fontSize: 32 }} />
              <Typography variant="h5" sx={{ color: themeColors.textPrimary }}>
                Real Estate Portfolio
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
              Add Property
            </Button>
          </Box>

          <PageNotice message={notice.message} onClose={notice.clear} />
          {summary && otherCurrencyNote(summary.otherCurrencies) && (
            <Typography variant="body2" sx={{ color: themeColors.textSecondary, mb: 2 }}>
              {otherCurrencyNote(summary.otherCurrencies)}
            </Typography>
          )}

          {/* Summary Cards */}
          {summary && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 2,
                mb: 3,
              }}
            >
              <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Total Value
                </Typography>
                <Typography
                  variant="h5"
                  sx={{ color: themeColors.textPrimary, fontWeight: 600 }}
                >
                  {money.format(summary.totalValue, summary.currency, 0)}
                </Typography>
                {summary.wholeValue !== summary.totalValue && (
                  <Typography variant="caption" sx={{ color: themeColors.textSecondary }}>
                    Your share. Whole properties: {money.format(summary.wholeValue, summary.currency, 0)}
                  </Typography>
                )}
              </Box>
              <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Total Equity
                </Typography>
                <Typography
                  variant="h5"
                  sx={{ color: themeColors.success, fontWeight: 600 }}
                >
                  {money.format(summary.totalEquity, summary.currency, 0)}
                </Typography>
                {summary.wholeEquity !== summary.totalEquity && (
                  <Typography variant="caption" sx={{ color: themeColors.textSecondary }}>
                    Your share. Whole properties: {money.format(summary.wholeEquity, summary.currency, 0)}
                  </Typography>
                )}
              </Box>
              <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Mortgage Balance
                </Typography>
                <Typography
                  variant="h5"
                  sx={{ color: themeColors.error, fontWeight: 600 }}
                >
                  {money.format(summary.totalMortgageBalance, summary.currency, 0)}
                </Typography>
              </Box>
              <Box sx={{ p: 2, bgcolor: themeColors.surfaceRaised, borderRadius: 2 }}>
                <Typography
                  variant="body2"
                  sx={{ color: themeColors.textSecondary }}
                >
                  Net Rental Income
                </Typography>
                <Typography
                  variant="h5"
                  sx={{
                    color:
                      summary.netMonthlyIncome >= 0
                        ? themeColors.primary
                        : themeColors.error,
                    fontWeight: 600,
                  }}
                >
                  {money.format(summary.netMonthlyIncome, summary.currency, 0)}/mo
                </Typography>
              </Box>
            </Box>
          )}

          {/* Properties Grid */}
          {properties.length === 0 ? (
            <Box
              sx={{
                textAlign: "center",
                py: 4,
                bgcolor: themeColors.surfaceRaised,
                borderRadius: 2,
              }}
            >
              <HomeIcon
                sx={{ fontSize: 48, color: themeColors.textSecondary, mb: 1 }}
              />
              <Typography sx={{ color: themeColors.textSecondary }}>
                No properties yet. Add one with the button above.
              </Typography>
            </Box>
          ) : (
            <Grid container spacing={2}>
              {properties.map((property) => (
                <Grid
                  key={property.id}
                  size={{
                    xs: 12,
                    md: 6
                  }}>
                  <Box
                    sx={{
                      p: 2,
                      bgcolor: themeColors.surfaceRaised,
                      borderRadius: 2,
                      border: `1px solid ${themeColors.surface}`,
                      "&:hover": { borderColor: themeColors.primary + "40" },
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        mb: 2,
                      }}
                    >
                      <Box
                        sx={{ display: "flex", alignItems: "center", gap: 2 }}
                      >
                        <Avatar sx={{ bgcolor: themeColors.primary + "30" }}>
                          {TYPE_ICONS[property.propertyType] || <HomeIcon />}
                        </Avatar>
                        <Box>
                          <Typography
                            sx={{
                              color: themeColors.textPrimary,
                              fontWeight: 600,
                            }}
                          >
                            {property.name}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ color: themeColors.textSecondary }}
                          >
                            {property.city ? `${property.city}, ` : ""}
                            {property.country}
                          </Typography>
                        </Box>
                      </Box>
                      <Box>
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => handleEdit(property)}
                            sx={{ color: themeColors.textSecondary }}
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            onClick={() => handleDelete(property.id)}
                            sx={{ color: themeColors.textSecondary }}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </Box>

                    <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
                      <Chip
                        label={TYPE_LABELS[property.propertyType]}
                        size="small"
                        sx={{
                          bgcolor: themeColors.surface,
                          color: themeColors.textPrimary,
                          fontSize: "0.7rem",
                        }}
                      />
                      {property.isPrimaryResidence && (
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
                      {property.isRental && (
                        <Chip
                          label="Rental"
                          size="small"
                          sx={{
                            bgcolor: themeColors.primary + "20",
                            color: themeColors.primary,
                            fontSize: "0.7rem",
                          }}
                        />
                      )}
                      {property.isVacationHome && (
                        <Chip
                          label="Vacation"
                          size="small"
                          sx={{
                            bgcolor: themeColors.secondary + "20",
                            color: themeColors.secondary,
                            fontSize: "0.7rem",
                          }}
                        />
                      )}
                    </Box>

                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 2,
                        mb: 2,
                      }}
                    >
                      <Box>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textSecondary }}
                        >
                          Current Value
                        </Typography>
                        <Typography
                          sx={{
                            color: themeColors.textPrimary,
                            fontWeight: 600,
                          }}
                        >
                          {money.format(property.currentValue, property.currency, 0)}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textSecondary }}
                        >
                          Equity
                        </Typography>
                        <Typography
                          sx={{ color: themeColors.success, fontWeight: 600 }}
                        >
                          {money.format(property.equity, property.currency, 0)}
                        </Typography>
                      </Box>
                    </Box>

                    {property.ownershipPercent < 100 && (
                      <Typography variant="caption" sx={{ color: themeColors.textSecondary, display: "block", mb: 2 }}>
                        Your share ({property.ownershipPercent} %): value {money.format((property.currentValue * property.ownershipPercent) / 100, property.currency, 0)}, equity{" "}
                        {money.format((property.equity * property.ownershipPercent) / 100, property.currency, 0)}
                      </Typography>
                    )}

                    {property.mortgages.length > 0 && (
                      <Box
                        sx={{
                          pt: 2,
                          borderTop: `1px solid ${themeColors.surface}`,
                        }}
                      >
                        <Button
                          size="small"
                          onClick={() => handleViewMortgages(property)}
                          sx={{ color: themeColors.primary }}
                        >
                          {property.mortgages.length} Mortgage
                          {property.mortgages.length > 1 ? "s" : ""} •{" "}
                          {money.format(property.mortgageBalance, property.currency, 0)} balance
                        </Button>
                      </Box>
                    )}

                    {property.isRental && property.rentalIncome && (
                      <Box sx={{ pt: 1 }}>
                        <Typography
                          variant="caption"
                          sx={{ color: themeColors.textSecondary }}
                        >
                          Rental Income:{" "}
                          {money.format(property.rentalIncome, property.currency, 0)}/mo
                        </Typography>
                      </Box>
                    )}
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}
        </CardContent>
      </Card>
      {/* Add/Edit Property Dialog */}
      <Dialog
        open={formOpen}
        onClose={handleFormClose}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: { sx: { bgcolor: themeColors.surface } }
        }}
      >
        <PropertyForm
          property={editingProperty}
          onSuccess={handleFormSuccess}
          onCancel={handleFormClose}
        />
      </Dialog>
      {/* Mortgage Details Dialog */}
      <Dialog
        open={mortgageDialogOpen}
        onClose={() => setMortgageDialogOpen(false)}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: { sx: { bgcolor: themeColors.surface } }
        }}
      >
        {selectedProperty && (
          <MortgageDetails
            property={selectedProperty}
            onClose={() => setMortgageDialogOpen(false)}
            onUpdate={fetchProperties}
          />
        )}
      </Dialog>
    </>
  );
}
