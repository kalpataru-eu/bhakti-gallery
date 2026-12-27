import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Бхакти архив",
  description: "Снимки, видео и аудио от Бхакти архива",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg">
      <body>{children}</body>
    </html>
  );
}
