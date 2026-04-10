"use client";

import { useState } from "react";
import { Loader2, ArrowRight } from "lucide-react";
import { getSafeSession } from "@/lib/supabase/client";

interface GuestAcceptModalProps {
  projectName: string;
  projectId: string;
  fileName: string;
  fileId: string;
  onAccepted: () => void;
  onDeclined: () => void;
}

export function GuestAcceptModal({
  projectName,
  projectId,
  fileName,
  fileId,
  onAccepted,
  onDeclined,
}: GuestAcceptModalProps) {
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAccept = async () => {
    setAccepting(true);
    setError(null);
    try {
      const session = await getSafeSession();
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/projects/${projectId}/guest-accept`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ file_id: fileId }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to join");
      }

      onAccepted();
    } catch (err: any) {
      setError(err.message || "Something went wrong");
      setAccepting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-[420px] mx-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="rounded-2xl shadow-2xl overflow-hidden bg-[#1c1c1e] border border-[#2c2c2e]">
          {/* Hero section — gradient bg with title and icon */}
          <div className="relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-[#2563EB]/50 via-[#3B82F6]/30 to-[#60A5FA]/15" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1c1c1e] via-[#1c1c1e]/60 to-transparent" />

            <div className="relative px-7 pt-8 pb-6">
              <div>
                <h2 className="text-[26px] font-bold text-white leading-tight">
                  Join {projectName}
                </h2>
                <p className="text-[15px] text-white/40 mt-1">
                  as a guest reviewer
                </p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="px-7 pt-4 pb-5">
            <p className="text-[13px] text-white/40 leading-relaxed">
              You&apos;ve been invited to review{" "}
              <span className="text-white/60 font-medium">{fileName}</span>.
              Join to view the file and leave feedback.
            </p>

            {error && (
              <p className="text-xs text-red-400 mt-3">{error}</p>
            )}
          </div>

          {/* CTA */}
          <div className="px-7 pb-5">
            <button
              onClick={handleAccept}
              disabled={accepting}
              className="flex items-center justify-center gap-2 w-full h-11 rounded-xl text-sm font-semibold bg-white text-[#1c1c1e] hover:bg-white/90 transition-colors disabled:opacity-60"
            >
              {accepting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Join as Guest
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
