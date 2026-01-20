import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Get in touch with the kloudboard team. We're here to help with any questions about our platform.",
  openGraph: {
    title: "Contact Us | kloudboard",
    description: "Get in touch with the kloudboard team. We're here to help.",
    images: ["/og-image.png"],
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
