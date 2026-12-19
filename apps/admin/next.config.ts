import type { NextConfig } from "next";

const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@atg/core", "@atg/db"],
  serverExternalPackages: ["@react-pdf/renderer"],
  poweredByHeader: false,
  async headers() {
    return [
      // Invoice PDFs are shown in a frame on the invoice page, so they may be framed by this site only.
      { source: "/invoices/:id/pdf", headers: [...common, { key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      { source: "/((?!invoices/[^/]+/pdf).*)", headers: [...common, { key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
};

export default nextConfig;
