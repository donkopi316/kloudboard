"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Eye, MessageSquare } from "lucide-react";
import type { GuestReviewer } from "@/lib/types/drive.types";

interface GuestReviewerPromptProps {
  fileName: string;
  canComment: boolean;
  onSubmit: (reviewer: GuestReviewer) => void;
}

export function GuestReviewerPrompt({ fileName, canComment, onSubmit }: GuestReviewerPromptProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name");
      return;
    }
    if (!email.trim() || !isValidEmail(email.trim())) {
      setError("Please enter a valid email");
      return;
    }
    setError("");
    onSubmit({ name: name.trim(), email: email.trim() });
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] flex items-center justify-center" style={{ paddingBottom: "10vh" }}>
      <div className="w-full max-w-sm">
        <div className="bg-white rounded-2xl border border-[#E4E7EB] shadow-lg overflow-hidden">
          {/* Header */}
          <div className="px-6 pt-6 pb-4 text-center">
            <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <Eye className="h-5 w-5 text-gray-500" />
            </div>
            <h1 className="text-lg font-semibold text-gray-900">Review invitation</h1>
            <p className="text-sm text-gray-500 mt-1 truncate px-2">{fileName}</p>
          </div>

          {/* Description */}
          <div className="px-6 pb-4">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 text-xs text-gray-500">
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              {canComment
                ? "You can view, comment, annotate, and reply on this review"
                : "You can view this review (read-only)"}
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit}>
            <div className="px-6 pb-4 space-y-3">
              <div>
                <label htmlFor="guest-name" className="text-xs text-gray-500 font-medium mb-1 block">
                  Your name
                </label>
                <Input
                  id="guest-name"
                  value={name}
                  onChange={(e) => { setName(e.target.value); setError(""); }}
                  placeholder="Enter your name"
                  className="h-10 text-sm border-[#E4E7EB] rounded-lg"
                  autoFocus
                />
              </div>
              <div>
                <label htmlFor="guest-email" className="text-xs text-gray-500 font-medium mb-1 block">
                  Email address
                </label>
                <Input
                  id="guest-email"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  placeholder="you@example.com"
                  className="h-10 text-sm border-[#E4E7EB] rounded-lg"
                />
              </div>
              {error && (
                <p className="text-xs text-red-500">{error}</p>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-[#E4E7EB] bg-gray-50">
              <Button
                type="submit"
                className="w-full bg-gray-900 text-white hover:bg-gray-800"
                size="sm"
              >
                Continue to review
              </Button>
            </div>
          </form>
        </div>

        <p className="text-center text-xs text-gray-400 mt-4">
          Your name will appear on any comments you leave
        </p>
      </div>
    </div>
  );
}
