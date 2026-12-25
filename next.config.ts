import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "@node-rs/bcrypt", "pdfkit", "exceljs"],
  experimental: { optimizePackageImports: ["lucide-react"] },
  // Safety headers on every page: no showing our pages inside other websites (clickjacking),
  // no guessing of file types, and no full links sent to other websites.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // The Content-Security-Policy is made in src/lib/csp.ts and set in src/proxy.ts.
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
