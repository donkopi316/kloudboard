"use client";

import { AuthForm } from "@/components/auth/auth-form";
import { AnimatedKanbanDemo } from "@/components/auth/animated-kanban-demo";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CloudStream } from "@/components/auth/cloud-stream";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Gift, X } from "lucide-react";

function ReferralModal() {
  const searchParams = useSearchParams();
  const referralCode = searchParams.get("via") || searchParams.get("fpr");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (referralCode) {
      try {
        localStorage.setItem("kloudboard_referred", "true");
      } catch {
        // silent
      }
      setOpen(true);
    }
  }, [referralCode]);

  if (!referralCode) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="p-0 gap-0 max-w-sm overflow-hidden bg-white border-gray-200 shadow-2xl rounded-2xl [&>button]:hidden">
        <DialogTitle className="sr-only">Referral discount</DialogTitle>
        <DialogDescription className="sr-only">You have been referred and get 20% off</DialogDescription>

        {/* Close button */}
        <button
          onClick={() => setOpen(false)}
          className="absolute top-3 right-3 h-7 w-7 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors flex items-center justify-center z-10"
        >
          <X className="h-3.5 w-3.5 text-gray-500" />
        </button>

        <div className="flex flex-col items-center text-center px-8 pt-10 pb-8">
          {/* Icon */}
          <div className="h-14 w-14 rounded-2xl bg-gray-100 flex items-center justify-center mb-5">
            <Gift className="h-6 w-6 text-gray-600" />
          </div>

          {/* Badge */}
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-900 text-white mb-3">
            Exclusive offer
          </span>

          {/* Heading */}
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            You&apos;ve unlocked a special 20% discount on kloudboard.
          </h2>

          {/* Description */}
          <p className="text-sm text-gray-500 mb-6">
            Your 20% discount on everything will be automatically applied for 3 months when you sign up.
          </p>

          {/* CTA */}
          <button
            onClick={() => setOpen(false)}
            className="w-full h-11 rounded-xl text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 transition-colors"
          >
            Join now
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const code = searchParams.get('code');
    if (code) {
      router.replace(`/auth/callback?code=${code}`);
    }
  }, [searchParams, router]);

  return (
    <div className="min-h-screen flex bg-white">
      {/* Left side — form */}
      <div className="w-full lg:w-1/2 bg-white flex flex-col items-center justify-center px-10 py-12 relative">
        <div className="w-full max-w-[420px]">
          <Suspense fallback={<div>Loading...</div>}>
            <AuthForm />
          </Suspense>
        </div>
      </div>

      {/* Right side — hero panel */}
      <div className="hidden lg:flex lg:w-1/2 items-center justify-center p-4 relative bg-white">
        <div className="absolute inset-4 rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700 overflow-hidden">
          {/* Ambient glow */}
          <div className="absolute top-20 left-20 w-96 h-96 bg-blue-400/20 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '8s' }} />
          <div className="absolute bottom-20 right-20 w-96 h-96 bg-blue-300/20 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '10s', animationDelay: '2s' }} />

          <CloudStream />
        </div>

        <div className="relative z-10 flex items-center justify-center w-full max-w-2xl">
          <AnimatedKanbanDemo />
        </div>
      </div>

      {/* Referral discount modal */}
      <Suspense fallback={null}>
        <ReferralModal />
      </Suspense>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
}
