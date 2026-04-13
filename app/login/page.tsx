"use client";

import { AuthForm } from "@/components/auth/auth-form";
import { AnimatedKanbanDemo } from "@/components/auth/animated-kanban-demo";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CloudStream } from "@/components/auth/cloud-stream";
import { ReferralModal } from "@/components/referral-modal";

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
