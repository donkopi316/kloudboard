export const dynamic = "force-dynamic";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Analytics } from "@vercel/analytics/react";
import { ConsoleFilter } from "@/components/console-filter";
import { Providers } from "./providers";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600", "700"],
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#6366F1',
};

export const metadata: Metadata = {
  title: {
    default: 'kloudboard',
    template: '%s | kloudboard',
  },
  description: 'The all-in-one workspace for content creators and creative teams. Manage projects, pay your team globally, communicate, and collaborate — all in one place.',
  metadataBase: new URL('https://app.kloudboard.com'),
  keywords: [
    'content creator workspace',
    'creative team management',
    'project management for creators',
    'team payment platform',
    'creator collaboration tool',
    'kanban board for creators',
    'global team payments',
    'content production workflow',
    'youtube team management',
    'creator economy tools',
  ],
  authors: [{ name: 'kloudboard' }],
  creator: 'kloudboard',
  publisher: 'kloudboard',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon-192x192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512x512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    other: [
      {
        rel: 'mask-icon',
        url: '/logo.png',
      },
    ],
  },
  manifest: '/manifest.json',
  openGraph: {
    title: 'kloudboard — The Workspace for Creative Teams',
    description: 'The all-in-one workspace for content creators. Manage projects, pay your team globally, and collaborate — all in one place.',
    url: 'https://app.kloudboard.com',
    siteName: 'kloudboard',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'kloudboard — The workspace for creative teams',
        type: 'image/png',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'kloudboard — The Workspace for Creative Teams',
    description: 'The all-in-one workspace for content creators. Manage projects, pay your team globally, and collaborate — all in one place.',
    images: ['/og-image.png'],
    creator: '@kloudboard',
    site: '@kloudboard',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: 'https://app.kloudboard.com',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`h-full ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className={`${inter.className} antialiased bg-background text-foreground`}>
        {process.env.NEXT_PUBLIC_FIRSTPROMOTER_ENABLED === "true" && (
          <>
            <Script src="/fprmain.js" strategy="beforeInteractive" />
            <Script src="https://cdn.firstpromoter.com/fpr.js" strategy="afterInteractive" />
          </>
        )}
        <ConsoleFilter />
        <Providers>
          {children}
          <Toaster />
          <Analytics />
        </Providers>
      </body>
    </html>
  );
}
