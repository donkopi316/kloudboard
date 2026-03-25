import type { Metadata } from "next";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to kloudboard — The all-in-one workspace for content creators and creative teams.",
  openGraph: {
    title: "Sign In | kloudboard",
    description: "Sign in to your kloudboard workspace to manage projects, pay your team, and collaborate.",
    images: ["/og-image.png"],
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}