import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppHeader } from "@/components/app-header";
import { LogoProvider } from "@/components/company/logo-context";
import { text } from "@/lib/text";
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
  title: text.appName,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-3 focus:py-1.5 focus:text-sm"
        >
          {text.header.skipToContent}
        </a>
        <LogoProvider enabled={Boolean(process.env.LOGO_DEV_API_KEY)}>
          <AppHeader />
          {children}
        </LogoProvider>
        <footer className="mt-auto px-6 py-4 text-center text-xs text-muted-foreground">
          <a href="https://logo.dev" target="_blank" rel="noopener noreferrer" className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {text.logos.credit}
          </a>
        </footer>
      </body>
    </html>
  );
}
