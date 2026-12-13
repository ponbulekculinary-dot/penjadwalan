import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Jadwal Kamera",
    short_name: "Jadwal Kamera",
    description: "Jadwal pelayanan, ketersediaan, dan uang kas Tim Kamera Tamsir × MOI.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F6F8FC",
    theme_color: "#172844",
    prefer_related_applications: false,
    icons: [
      { src: "/app-icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
