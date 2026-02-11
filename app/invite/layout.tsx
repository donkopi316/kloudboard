"use client";

import { AuthProvider } from "@/contexts/auth-context";

export default function InviteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthProvider>{children}</AuthProvider>;
}
