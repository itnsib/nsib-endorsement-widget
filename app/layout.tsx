/**
 * Author: Vinodkumar
 * Since: 2026-11-10
 */
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Endorsement",
  description: "NSIB — endorsements created and ongoing, per handler",
  applicationName: "Endorsement",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Endorsement", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#fbf8f1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
