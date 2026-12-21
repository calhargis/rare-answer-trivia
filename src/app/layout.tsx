import type { Metadata } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

// Both fonts are SIL Open Font License 1.1 and are self-hosted at build time.
const display = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-press-start",
  display: "swap",
});
const body = VT323({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-vt323",
  display: "swap",
});

export const metadata: Metadata = {
  title: SITE.name,
  description: SITE.tagline,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
