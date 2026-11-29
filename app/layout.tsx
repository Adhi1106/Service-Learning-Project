import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { cookies } from "next/headers";
import { THEME_COOKIE, parseTheme } from "@/lib/theme";
import "./globals.css";

// Geist is downloaded once at build time and served by the app itself, so the
// laptop needs no internet connection while the app is running.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CareTrack", template: "%s · CareTrack" },
  description: "Attendance, health and stock tracking for Grace and Light Trust, Hoskote.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0c" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // "system" leaves the attribute off, and the CSS follows the device setting.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`} data-theme={theme === "system" ? undefined : theme}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
