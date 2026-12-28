import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

const lettering = Montserrat({
  subsets: ["cyrillic"],
  weight: ["500", "700"],
  variable: "--font-brand",
});

export const metadata: Metadata = {
  title: "Бхакти архив",
  description: "Снимки, видео и аудио от Бхакти архива",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bg" className={lettering.variable}>
      <body>{children}</body>
    </html>
  );
}
