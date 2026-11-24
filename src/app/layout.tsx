import "./globals.css";
export const metadata = {
  title: "Jadwal Kamera",
  description: "Tim Kamera Tamsir × MOI",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
