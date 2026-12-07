import type { MetadataRoute } from "next";

// App icon for "Add to Home Screen". Icon files are in public/brand/.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Streamfeet",
    short_name: "Streamfeet",
    description: "Verified creators. Foot photos and live streams.",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/brand/streamfeet-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/streamfeet-icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/streamfeet-icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
