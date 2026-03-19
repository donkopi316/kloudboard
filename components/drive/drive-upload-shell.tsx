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
  onStorageLimitHit?: () => void;
}

export function DriveUploadShell({
  children,
  onStorageLimitHit,
}: DriveUploadShellProps) {
  return (
    <UploadProvider onStorageLimitHit={onStorageLimitHit}>
      {children}
      <GlobalUploadPanel />
    </UploadProvider>
  );
}

