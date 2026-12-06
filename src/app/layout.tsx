import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Schibsted Grotesk: en nordisk grotesk med tydelige tal – godt til priser.
const skrift = localFont({
  src: [
    { path: "./fonts/SchibstedGrotesk-latin.woff2", weight: "400 900", style: "normal" },
    { path: "./fonts/SchibstedGrotesk-latin-ext.woff2", weight: "400 900", style: "normal" },
  ],
  variable: "--font-skrift",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Dine Tilbud", template: "%s · Dine Tilbud" },
  description: "Ugens tilbud fra de supermarkeder, du selv vælger – med søgeord og de bedste tilbud først.",
  applicationName: "Dine Tilbud",
  appleWebApp: { capable: true, title: "Dine Tilbud", statusBarStyle: "default" },
  // Privat app: skal ikke kunne findes i søgemaskiner.
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="da" className={`${skrift.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
