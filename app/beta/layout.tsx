import type { Metadata } from "next";

export const metadata: Metadata = {
  title: 'Join the Beta Waitlist',
  description: 'Sign up for early access to kloudboard — the all-in-one workspace for creative teams. Manage projects, pay your team globally, and collaborate. Beta launching January 2026. Get 50% off for life.',
  openGraph: {
    title: 'kloudboard — Join the Beta Waitlist',
    description: 'Sign up for early access to the all-in-one workspace for creative teams. Beta launching January 2026. Get 50% off for life.',
    url: 'https://dev.d2cepym8dp8rmt.amplifyapp.com/beta',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'kloudboard — Sign up to the beta waitlist. Launching January 2026.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'kloudboard — Join the Beta Waitlist',
    description: 'Sign up for early access to the all-in-one workspace for creative teams. Beta launching January 2026. Get 50% off for life.',
    images: ['/og-image.png'],
  },
  alternates: {
    canonical: 'https://dev.d2cepym8dp8rmt.amplifyapp.com/beta',
  },
};

export default function BetaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div id="beta-scroll-container" className="fixed inset-0 overflow-y-auto overflow-x-hidden bg-white scroll-smooth">
      {children}
    </div>
  );
}
