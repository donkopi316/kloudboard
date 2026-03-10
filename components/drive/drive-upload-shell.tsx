"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { UploadProvider } from "@/contexts/upload-context";

const GlobalUploadPanel = dynamic(
  () =>
    import("@/components/drive/global-upload-panel").then((m) => ({
      default: m.GlobalUploadPanel,
    })),
  { ssr: false },
);

interface DriveUploadShellProps {
  children: ReactNode;
}

export function DriveUploadShell({ children }: DriveUploadShellProps) {
  return (
    <UploadProvider>
      {children}
      <GlobalUploadPanel />
    </UploadProvider>
  );
}

