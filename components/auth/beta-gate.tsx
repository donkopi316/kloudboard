"use client";

import { useEffect, useState, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

interface BetaGateProps {
  children: React.ReactNode;
  userEmail: string | undefined | null;
}

export function BetaGate({ children, userEmail }: BetaGateProps) {
  const [status, setStatus] = useState<'loading' | 'allowed' | 'not_listed' | 'pending_approval'>('loading');
  const router = useRouter();
  const isCheckingRef = useRef(false);
  const lastCheckedEmailRef = useRef<string | null>(null);

  useEffect(() => {
    async function checkBetaStatus() {
      if (isCheckingRef.current) {
        return;
      }

      if (userEmail && lastCheckedEmailRef.current === userEmail) {
        return;
      }

      if (!userEmail) {
        setStatus('not_listed');
        return;
      }

      isCheckingRef.current = true;
      lastCheckedEmailRef.current = userEmail;

      try {
        const base = (process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000");
        const url = `${base}/beta/status?email=${encodeURIComponent(userEmail)}`;
        
        const res = await fetch(url, {
          method: "GET",
          headers: { Accept: "application/json" },
          credentials: "omit" 
        });
        
        if (!res.ok) {
          const errorText = await res.text();
          let errorData;
          try {
            errorData = JSON.parse(errorText);
          } catch {
            errorData = { message: errorText };
          }
          setStatus("not_listed");
          return;
        }
        
        const data = await res.json();
        const statusValue = data?.status ?? data?.data?.status;
        if (statusValue === "allowed" || statusValue === "not_listed" || statusValue === "pending_approval") {
          setStatus(statusValue);
        } else {
          setStatus("not_listed");
        }
      } catch {
        setStatus("not_listed");
      } finally {
        isCheckingRef.current = false;
      }
    }

    checkBetaStatus();
  }, [userEmail]);

  if (status === 'loading') {
    return (
      <div className="h-full w-full flex items-center justify-center bg-gray-50" style={{ paddingBottom: '10vh' }}>
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-500">Checking beta status...</p>
        </div>
      </div>
    );
  }

  if (status === 'not_listed') {
    return (
      <div className="min-h-screen w-full relative">
        <div className="absolute inset-0 pointer-events-none">
          {children}
        </div>
        
        <div className="absolute inset-0 bg-black/20 backdrop-blur-sm z-40" />
        
        <div className="relative z-50 min-h-screen w-full flex items-center justify-center p-4" style={{ paddingBottom: '10vh' }}>
          <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-8 text-center border border-gray-100">
            
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Join the Waitlist</h1>
            
            <p className="text-gray-600 mb-6 leading-relaxed">
              You are not on the beta waitlist yet. Please sign up to get access.
            </p>
            
            <Button 
              className="w-full bg-blue-600 hover:bg-blue-700"
              onClick={() => router.push('/beta')}
            >
              Sign Up for Beta
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'pending_approval') {
    return (
      <div className="min-h-screen w-full relative">
        <div className="absolute inset-0 pointer-events-none">
          {children}
        </div>
        
        <div className="absolute inset-0 bg-black/20 backdrop-blur-sm z-40" />
        
        <div className="relative z-50 min-h-screen w-full flex items-center justify-center p-4" style={{ paddingBottom: '10vh' }}>
          <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl p-8 text-center border border-gray-100">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Private Beta Access</h1>
            
            <p className="text-gray-600 mb-6 leading-relaxed">
              You are not accepted into the beta yet. We're rolling out access gradually.
            </p>
            
            <div className="bg-blue-50 rounded-xl p-4 mb-6 text-sm text-blue-800">
              Have any questions? Email us at <br/>
              <a href="mailto:support@app.kloudboard.com" className="font-semibold hover:underline">support@app.kloudboard.com</a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <div className="h-full w-full overflow-hidden">{children}</div>;
}
