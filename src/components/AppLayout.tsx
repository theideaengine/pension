"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PageNotice, useNotice } from "@/components/Notice";
import { useMoney } from "@/components/CurrencyProvider";
import { requestJson, jsonInit } from "@/lib/client-api";
import Link from "next/link";
import {
  Alert,
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  IconButton,
  Typography,
  Divider,
  AppBar,
  Toolbar,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import DashboardIcon from "@mui/icons-material/Dashboard";
import SavingsIcon from "@mui/icons-material/Savings";
import CalculateIcon from "@mui/icons-material/Calculate";
import CasinoIcon from "@mui/icons-material/Casino";
import CompareIcon from "@mui/icons-material/CompareArrows";
import PortfolioIcon from "@mui/icons-material/AccountBalance";
import HoldingsIcon from "@mui/icons-material/ShowChart";
import FlagIcon from "@mui/icons-material/Flag";
import BudgetIcon from "@mui/icons-material/Receipt";
import CashFlowIcon from "@mui/icons-material/SwapVert";
import HomeIcon from "@mui/icons-material/HomeWork";
import HealthIcon from "@mui/icons-material/HealthAndSafety";
import EstateIcon from "@mui/icons-material/Gavel";
import PlacesIcon from "@mui/icons-material/Public";
import AdviserIcon from "@mui/icons-material/QuestionAnswer";
import SettingsIcon from "@mui/icons-material/Settings";
import MenuIcon from "@mui/icons-material/Menu";
import LogoutIcon from "@mui/icons-material/Logout";
import { tokens } from "@/theme/tokens";

const NAV_WIDTH = parseInt(tokens.layout.navWidth, 10);

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

/** Every page of the app, grouped. All of them are visible from 768 px. */
export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Plan",
    items: [
      { label: "Overview", path: "/dashboard", icon: <DashboardIcon /> },
      { label: "My pensions", path: "/pensions", icon: <SavingsIcon /> },
      { label: "Calculators", path: "/calculators", icon: <CalculateIcon /> },
      { label: "Projection", path: "/retirement/monte-carlo", icon: <CasinoIcon /> },
      { label: "Scenarios", path: "/scenarios", icon: <CompareIcon /> },
      { label: "Goals", path: "/goals", icon: <FlagIcon /> },
    ],
  },
  {
    title: "Money",
    items: [
      { label: "Portfolio", path: "/portfolio", icon: <PortfolioIcon /> },
      { label: "Holdings", path: "/portfolio/holdings", icon: <HoldingsIcon /> },
      { label: "Budget", path: "/budget", icon: <BudgetIcon /> },
      { label: "Cash flow", path: "/cash-flow", icon: <CashFlowIcon /> },
    ],
  },
  {
    title: "Life",
    items: [
      { label: "Property", path: "/properties", icon: <HomeIcon /> },
      { label: "Healthcare", path: "/healthcare", icon: <HealthIcon /> },
      { label: "Estate", path: "/estate-planning", icon: <EstateIcon /> },
      { label: "Places to retire", path: "/retirement-destinations", icon: <PlacesIcon /> },
    ],
  },
  {
    title: "Help",
    items: [
      { label: "AI adviser", path: "/ai-advisor", icon: <AdviserIcon /> },
      { label: "Settings", path: "/settings", icon: <SettingsIcon /> },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** The item whose path is the longest match for the current page. */
export function activeItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.filter((i) => pathname === i.path || pathname.startsWith(i.path + "/")).sort(
    (a, b) => b.path.length - a.path.length,
  )[0];
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const theme = useTheme();
  const permanent = useMediaQuery(theme.breakpoints.up("md"));

  const router = useRouter();
  const notice = useNotice();
  const { failed: currencyFailed } = useMoney();

  const logout = async () => {
    try {
      await requestJson("/api/auth/logout", jsonInit("POST"), "Could not sign out");
    } catch (error) {
      notice.fail(error, "Could not sign out. Try again.");
      return;
    }
    // replace without refresh: a refresh would redraw this page signed out and log failed requests.
    router.replace("/login");
  };

  const current = activeItem(pathname);

  const nav = (
    <Box
      component="nav"
      aria-label="Main"
      sx={{ height: "100%", display: "flex", flexDirection: "column", bgcolor: tokens.color.ground, color: tokens.color.groundText }}
    >
      <Box sx={{ p: 2.5, display: "flex", alignItems: "center", gap: 1.25 }}>
        <Box sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: tokens.color.sun, flexShrink: 0 }} />
        <Box>
          <Typography variant="h6" sx={{ lineHeight: 1.2, color: "inherit" }}>
            Pension planner
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.75 }}>
            by The Idea Engine
          </Typography>
        </Box>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pb: 1 }}>
        {NAV_GROUPS.map((group) => (
          <List
            key={group.title}
            dense
            subheader={
              <Typography component="div" variant="body2" sx={{ px: 2.5, pt: 1.5, pb: 0.5, opacity: 0.7, fontWeight: 600 }}>
                {group.title}
              </Typography>
            }
          >
            {group.items.map((item) => {
              const active = current?.path === item.path;
              return (
                <ListItemButton
                  key={item.path}
                  component={Link}
                  href={item.path}
                  selected={active}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  sx={{
                    mx: 1,
                    borderRadius: tokens.radius.small,
                    color: "inherit",
                    "&:hover": { backgroundColor: tokens.color.groundHover },
                    "&.Mui-selected": { backgroundColor: tokens.color.groundActive },
                    "&.Mui-selected:hover": { backgroundColor: tokens.color.groundActive },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: "inherit" }}>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Box>
      <Divider sx={{ borderColor: tokens.color.groundLine }} />
      <ListItemButton onClick={logout} sx={{ m: 1, flexGrow: 0, borderRadius: tokens.radius.small, color: "inherit" }}>
        <ListItemIcon sx={{ minWidth: 36, color: "inherit" }}>
          <LogoutIcon />
        </ListItemIcon>
        <ListItemText primary="Sign out" />
      </ListItemButton>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      {permanent ? (
        <Drawer
          variant="permanent"
          sx={{ width: NAV_WIDTH, flexShrink: 0, "& .MuiDrawer-paper": { width: NAV_WIDTH, boxSizing: "border-box", border: 0 } }}
          open
        >
          {nav}
        </Drawer>
      ) : (
        <>
          <AppBar position="fixed" color="inherit" elevation={0} sx={{ borderBottom: `1px solid ${tokens.color.line}`, backgroundColor: tokens.color.surface }}>
            <Toolbar>
              <IconButton edge="start" aria-label="Menu" onClick={() => setOpen(true)} sx={{ mr: 1 }}>
                <MenuIcon />
              </IconButton>
              <Typography variant="h6" component="p" sx={{ m: 0 }}>
                {current?.label ?? "Pension planner"}
              </Typography>
            </Toolbar>
          </AppBar>
          <Drawer
            variant="temporary"
            open={open}
            onClose={() => setOpen(false)}
            ModalProps={{ keepMounted: true }}
            sx={{ "& .MuiDrawer-paper": { width: NAV_WIDTH, boxSizing: "border-box", border: 0 } }}
          >
            {nav}
          </Drawer>
        </>
      )}
      <Box
        component="main"
        sx={{ flex: 1, minWidth: 0, p: { xs: 2, md: 4 }, pt: { xs: 10, md: 4 } }}
      >
        <Box sx={{ maxWidth: tokens.layout.contentMax, mx: "auto" }}>
          <PageNotice message={notice.message} onClose={notice.clear} />
          {currencyFailed && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              Your currency setting could not be read, so amounts are shown in euro. Reload the page to try again.
            </Alert>
          )}
          {children}
          <Box sx={{ mt: 6, pt: 2, borderTop: `1px solid ${tokens.color.line}` }}>
            <Typography variant="caption" color="text.secondary">
              Estimates, not financial advice. Pension figures follow the official rules as of the date shown on each calculator.
            </Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
