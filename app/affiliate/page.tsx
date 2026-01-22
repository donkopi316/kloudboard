"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";

export default function AffiliatePage() {
  useEffect(() => {
    window.location.href = "https://app.kloudboard.com/affiliate";
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-primary" />
        <p className="text-muted-foreground">
          Redirecting to affiliate program...
        </p>
      </div>
    </div>
  );
}
