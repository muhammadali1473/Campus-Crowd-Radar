import type { Metadata } from "next";
import { Barlow_Condensed, Public_Sans, Noto_Sans_Arabic } from "next/font/google";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";

const display = Barlow_Condensed({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const urdu = Noto_Sans_Arabic({
  variable: "--font-urdu",
  subsets: ["arabic"],
});

const body = Public_Sans({
  variable: "--font-body",
  subsets: ["latin"],
});

export const viewport = { themeColor: "#eef1f4" };

export const metadata: Metadata = {
  title: "Campus Crowd Radar",
  description: "Live crowd levels for every spot on campus.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${urdu.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col"><I18nProvider>{children}</I18nProvider></body>
    </html>
  );
}
