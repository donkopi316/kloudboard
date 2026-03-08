import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Economy",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
