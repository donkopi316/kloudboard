import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Analytics } from "@vercel/analytics/react";
import { ConsoleFilter } from "@/components/console-filter";
import { Providers } from "./providers";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#3b82f6',
};

export const metadata: Metadata = {
  title: {
    default: 'kloudboard — The Workspace for Creative Teams',
    template: '%s | kloudboard',
  },
  description: 'The all-in-one workspace for content creators and creative teams. Manage projects, pay your team globally, communicate, and collaborate — all in one place. Launching January 2026.',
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
    description: 'The all-in-one workspace for content creators. Manage projects, pay your team globally, and collaborate — all in one place. Sign up for the beta waitlist.',
    url: 'https://app.kloudboard.com',
    siteName: 'kloudboard',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'kloudboard — Sign up to the beta waitlist. Launching January 2026.',
        type: 'image/png',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'kloudboard — The Workspace for Creative Teams',
    description: 'The all-in-one workspace for content creators. Manage projects, pay your team globally, and collaborate. Sign up for the beta waitlist.',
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
    <html lang="en" className="h-full">
      <body className={`${inter.className} antialiased bg-background text-foreground`}>
        <Providers>
          <ConsoleFilter />
          {children}
          <Toaster />
          <Analytics />
        </Providers>
      </body>
    </html>
  );
}
