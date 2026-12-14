import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "bcryptjs", "pdfkit", "exceljs"],
  experimental: { optimizePackageImports: ["lucide-react"] },
};

export default nextConfig;
