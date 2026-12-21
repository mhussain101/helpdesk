import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

// Bundled at build time and served from our own domain: the browser never asks a font host (docs/DESIGN.md, Type).
const inter = Inter({ subsets: ["latin"], weight: ["400", "600", "700"], display: "swap", variable: "--font-inter" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], weight: "700", display: "swap", variable: "--font-space-grotesk" });

export const metadata: Metadata = {
  title: "ChatNow",
  description: "One shared inbox for every email, form and chat your customers send.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-page font-sans text-ink">{children}</body>
    </html>
  );
}
