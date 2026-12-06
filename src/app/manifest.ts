import type { MetadataRoute } from "next";

// Gør at appen kan lægges på telefonens hjemmeskærm.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dine Tilbud",
    short_name: "Dine Tilbud",
    description: "Ugens tilbud fra de supermarkeder, du selv vælger.",
    lang: "da",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#e8532b",
    icons: [
      { src: "/ikon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/ikon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/ikon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
