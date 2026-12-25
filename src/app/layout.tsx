import type { Metadata } from "next";
import { Instrument_Serif, Hanken_Grotesk, Noto_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

const display = Instrument_Serif({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

const urdu = Noto_Sans_Arabic({
  variable: "--font-urdu",
  subsets: ["arabic"],
});

const body = Hanken_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
});

export const viewport = { themeColor: "#0b1b33" };

export const metadata: Metadata = {
  title: "Face Attendance",
  description: "Look at the camera and you are marked present. UET Mardan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${urdu.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<div className="h-[72px]" />}>
          <SiteHeader />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
