import type { Metadata } from "next";
import { AuthProvider } from "@/contexts/auth-context";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Simple, transparent pricing for kloudboard. Free forever plan with up to 50GB storage. Pay only as you scale with Pro features.",
  openGraph: {
    title: "Pricing | kloudboard",
    description: "Simple, transparent pricing. Free forever with up to 50GB storage. Pay only as you scale.",
    url: "https://app.kloudboard.com/pricing",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Pricing | kloudboard",
    description: "Simple, transparent pricing. Free forever with up to 50GB storage. Pay only as you scale.",
    images: ["/og-image.png"],
  },
  alternates: {
    canonical: "https://app.kloudboard.com/pricing",
  },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthProvider>{children}</AuthProvider>;
}
