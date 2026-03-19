"use client";

import { useState, useEffect } from "react";
import { ReviewViewer } from "@/components/drive/review-viewer";
import { GuestAcceptModal } from "@/components/drive/guest-accept-modal";
import { useAuth } from "@/contexts/auth-context";
import type { ReviewShareMode } from "@/lib/types/drive.types";

interface SharedReviewClientProps {
  file: {
    id: string;
    name: string;
    type: "file" | "folder" | "doc";
    mime_type?: string;
    url: string | null;
  };
  projectId: string;
  projectName: string;
  shareMode: ReviewShareMode;
  shareToken: string;
  /** Whether the authenticated user is already a project member */
  isMember?: boolean;
  /** Whether the user can comment/annotate (Editor) or only view (Viewer) */
  canComment?: boolean;
}

export function SharedReviewClient({
  file,
  projectId,
  projectName,
  shareMode,
  shareToken,
  isMember,
  canComment = true,
}: SharedReviewClientProps) {
  const { user, loading } = useAuth();
  const [hasAccepted, setHasAccepted] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeFading, setWelcomeFading] = useState(false);

  // Auto-dismiss welcome after 3 seconds
  useEffect(() => {
    if (!showWelcome) return;
    const fadeTimer = setTimeout(() => setWelcomeFading(true), 2500);
    const removeTimer = setTimeout(() => setShowWelcome(false), 3200);
    return () => { clearTimeout(fadeTimer); clearTimeout(removeTimer); };
  }, [showWelcome]);

  const handleClose = () => {
    if (typeof window !== "undefined") {
      window.history.back();
    }
  };

  // Wait for auth to resolve (but allow unauthenticated guests to view the review UI).
  if (loading) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#e8e8ec]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-gray-300 border-t-gray-900 animate-spin" />
          <p className="text-sm text-gray-500">Loading review...</p>
        </div>
      </div>
    );
  }

  const isUnauthenticated = !user;
  // If the user is authenticated but not a member (and hasn't accepted yet), show the accept modal
  const needsAccept = !!user && !isMember && !hasAccepted;

  if (needsAccept) {
    return (
      <GuestAcceptModal
        projectName={projectName}
        projectId={projectId}
        fileName={file.name}
        fileId={file.id}
        onAccepted={() => { setHasAccepted(true); setShowWelcome(true); }}
        onDeclined={handleClose}
      />
    );
  }

  // User is either a member or just accepted as guest
  const isGuest = !isMember && (isUnauthenticated || hasAccepted);
  const effectiveShowWelcome = showWelcome && !isUnauthenticated;

  return (
    <>
      {/* Welcome splash — full overlay, auto-fades */}
      {effectiveShowWelcome && (
        <div className={`fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity duration-700 ${welcomeFading ? "opacity-0" : "opacity-100"}`}>
          <div className="animate-in fade-in zoom-in-90 duration-500 text-center">
            <p className="text-4xl font-bold text-white">
              Welcome to {projectName}
            </p>
            <p className="text-lg text-white/40 mt-2">as a guest</p>
          </div>
        </div>
      )}

      <ReviewViewer
        file={{
          id: file.id,
          name: file.name,
          type: file.type,
          mime_type: file.mime_type,
          url: file.url ?? undefined,
        }}
        projectId={projectId}
        onClose={handleClose}
        guestMode={isGuest}
        shareToken={shareToken}
        viewOnly={!canComment}
        guestReviewer={
          isGuest && user && !isUnauthenticated
            ? {
                name:
                  (user as { full_name?: string }).full_name ||
                  (user as { email?: string }).email ||
                  "Guest",
                email: (user as { email?: string }).email || "",
              }
            : undefined
        }
      />
    </>
  );
}
