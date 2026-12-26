import { Box, Typography } from "@mui/material";

/** The centred card used by the sign-in and first-start screens. */
export default function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Box component="main" sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}>
      <Box className="card" sx={{ width: "100%", maxWidth: 440, p: 4 }}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 600 }}>
          Pension planner
        </Typography>
        <Typography variant="caption" color="text.secondary">
          by The Idea Engine
        </Typography>
        <Typography variant="h6" component="h2" sx={{ mt: 3, fontWeight: 600 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
            {subtitle}
          </Typography>
        )}
        {children}
      </Box>
    </Box>
  );
}
