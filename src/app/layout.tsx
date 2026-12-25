import type { Metadata } from "next";
import { Barlow_Condensed, Public_Sans, Noto_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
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
