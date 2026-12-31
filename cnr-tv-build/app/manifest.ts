import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AzMet TV® — Türkiye'nin Müzik Televizyonu",
    short_name: "AzMet TV",
    description: "AzMet TV® — 7/24 dijital müzik televizyonu.",
    start_url: "/",
    scope: "/",
    display: "fullscreen",
    background_color: "#08090c",
    theme_color: "#08090c",
    orientation: "any",
    icons: [
      {
        src: "/azmet-symbol.webp",
        sizes: "any",
        type: "image/webp",
        purpose: "any maskable"
      }
    ]
  };
}
