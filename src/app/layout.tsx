import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { INSTALL_SCRIPT } from "@/lib/install";
import { THEME_SCRIPT } from "@/lib/theme";
import { VIEW_SCRIPT } from "@/lib/view";
import "./globals.css";

const lettering = Montserrat({
  subsets: ["cyrillic"],
  weight: ["500", "700"],
  variable: "--font-brand",
});

const local = process.env.NODE_ENV === "development";

export const metadata: Metadata = {
  title: "Бхакти архив",
  description: "Снимки, видео и аудио от Бхакти архива",
  // Red in the tab of the live site, blue in that of a developer's copy.
  icons: { icon: local ? "/tab-test.png" : "/tab.png", apple: local ? "/test-192.png" : "/apple-icon.png" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script below changes the element before React sees it.
    <html lang="bg" className={lettering.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: [THEME_SCRIPT, VIEW_SCRIPT, INSTALL_SCRIPT].join(";") }} />
      </head>
      <body>
        {/* A developer's copy says so on every page, sign-in included. */}
        {local && <div className="test-bar">ТЕСТ · пробно приложение</div>}
        {children}
      </body>
    </html>
  );
}
