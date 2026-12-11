import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter, Source_Serif_4 } from "next/font/google";
import Script from "next/script";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { LogoProvider } from "@/components/company/logo-context";
import { initScript } from "@/lib/appearance";
import { AppearanceSync } from "@/components/settings/appearance-sync";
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

// The two extra fonts are only used when chosen in Settings, so they are not preloaded.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  preload: false,
});

const serif = Source_Serif_4({
  variable: "--font-serif",
  subsets: ["latin"],
  preload: false,
});

export const metadata: Metadata = {
  title: text.appName,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${serif.variable} h-full antialiased`}
      // The default look; the init script below swaps in the chosen one before the first paint.
      data-theme="mono"
      data-radius="standard"
      data-density="standard"
      data-bg="plain"
      data-table="plain"
      data-font="geist"
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <Script id="appearance-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: initScript }} />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-3 focus:py-1.5 focus:text-sm"
        >
          {text.header.skipToContent}
        </a>
        <LogoProvider enabled={Boolean(process.env.LOGO_DEV_API_KEY)}>
          <AppHeader />
          {/* The shared look from the database, which corrects the cookie copy when they differ. */}
          <Suspense fallback={null}>
            <AppearanceSync />
          </Suspense>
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
