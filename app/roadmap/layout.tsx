import type { Metadata } from "next";
import { AuthProvider } from "@/contexts/auth-context";

export const metadata: Metadata = {
  title: "Roadmap | kloudboard",
  description:
    "See what we're building next. Vote on features and help shape kloudboard.",
  openGraph: {
    title: "Roadmap | kloudboard",
    description:
      "See what we're building next. Vote on features and help shape kloudboard.",
    url: "https://app.kloudboard.com/roadmap",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Roadmap | kloudboard",
    description:
      "See what we're building next. Vote on features and help shape kloudboard.",
    images: ["/og-image.png"],
  },
  alternates: {
    canonical: "https://app.kloudboard.com/roadmap",
  },
};

export default function RoadmapLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthProvider>{children}</AuthProvider>;
}
