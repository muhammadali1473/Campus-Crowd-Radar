import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree, Noto_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
});

const urdu = Noto_Sans_Arabic({
  variable: "--font-urdu",
  subsets: ["arabic"],
});

const body = Figtree({
  variable: "--font-body",
  subsets: ["latin"],
});

export const viewport = { themeColor: "#0b3d3a" };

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
