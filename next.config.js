/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  typescript: { ignoreBuildErrors: false },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
    optimizePackageImports: ["@mui/icons-material", "@mui/material", "recharts", "lucide-react"],
  },
};

module.exports = nextConfig;
