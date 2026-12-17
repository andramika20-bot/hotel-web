import "./globals.css";

export const metadata = {
  title: "Hotel Arunika | Sistem Booking",
  description: "Aplikasi pengelolaan kamar dan booking hotel.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
