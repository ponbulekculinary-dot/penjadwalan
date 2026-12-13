import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Jadwal Kamera",
  description: "Tim Kamera Tamsir × MOI",
  icons: {
    icon: { url: "/app-icons/icon-32.png", sizes: "32x32", type: "image/png" },
    apple: { url: "/app-icons/apple-180.png", sizes: "180x180", type: "image/png" },
  },

};
export const viewport: Viewport = { themeColor: "#172844" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
