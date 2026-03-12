"use client";

import { AuthProvider } from "@/contexts/auth-context";
import { AiPanelProvider } from "@/contexts/ai-panel-context";

export default function ShareLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <AiPanelProvider>{children}</AiPanelProvider>
    </AuthProvider>
  );
}
