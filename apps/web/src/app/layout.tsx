import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "MatterTest", description: "Internal agentic test management" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Extensions such as LastPass add attributes to <html> before React loads; that's not a real mismatch.
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
