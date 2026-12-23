import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["@libsql/client"],
  async redirects() {
    return [
      {
        source: "/games/aoe2/tournaments/t90-titans-league-6-gold-replacement-qualifier",
        destination: "/games/aoe2/tournaments/923",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
    ];
  },
};

export default nextConfig;
