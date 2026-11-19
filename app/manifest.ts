import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JobRadar", short_name: "JobRadar", description: "Your private career workspace.",
    id: "/", start_url: "/", scope: "/", display: "standalone", orientation: "any",
    background_color: "#0c0e16", theme_color: "#0c0e16", categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
