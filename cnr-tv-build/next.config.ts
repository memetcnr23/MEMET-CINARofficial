import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [
            {
              type: "header",
              key: "user-agent",
              value: ".*(SMART-TV|SmartTV|smarttv|smart tv|Tizen|tizen|Web0S|webOS|webos|NetCast|netcast|BRAVIA|Bravia|bravia|Google TV|GoogleTV|Android TV|AndroidTV|android tv|AFT[A-Z0-9]+|Viera|VIDAA|Hisense|hisense|Roku|CE-HTML|Opera TV|HbbTV|hbbtv|Yandex|yandex|YaBrowser|YABrowser|yabrowser|Yowser|YOWSER).*"
            }
          ],
          destination: "/tv-compat.html"
        }
      ]
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
        ]
      },
      {
        source: "/istatistikler",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" },
          { key: "Cache-Control", value: "private, no-store, max-age=0" }
        ]
      },
      {
        source: "/api/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }]
      }
    ];
  }
};

export default nextConfig;
