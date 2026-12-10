import type { Metadata } from "next";
import localFont from "next/font/local";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { ToastProvider } from "@/components/app/toast";
import { marketingSans } from "./marketing-font";
import "./globals.css";

const inter = localFont({
  src: "./fonts/inter.woff2",
  variable: "--font-inter",
  weight: "400 700",
  display: "swap",
});

const libreBaskerville = localFont({
  src: "./fonts/libre-baskerville.woff2",
  variable: "--font-vizora-display",
  weight: "400 700",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const marketingOrigin = getMarketingOrigin();

export const metadata: Metadata = {
  metadataBase: marketingOrigin ? new URL(marketingOrigin) : undefined,
  title: {
    default: "Product selection and follow-up for showrooms",
    template: "%s | Vizora",
  },
  description:
    "Vizora helps independent showrooms guide customers from a showroom visit to a buying decision with shared product selections and informed follow-up.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${libreBaskerville.variable} ${marketingSans.variable} vizora-responsive h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Inter:wght@400;500;700&family=Playfair+Display:wght@700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-full bg-canvas text-ink">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
