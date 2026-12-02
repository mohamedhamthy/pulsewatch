import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DemoStoreProvider } from "@/lib/demo-store";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PulseWatch — Website uptime monitoring",
  description: "Monitor services, manage incidents, and keep your team informed.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><DemoStoreProvider>{children}</DemoStoreProvider></body>
    </html>
  );
}
