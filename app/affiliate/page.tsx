"use client";

import { useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export default function AffiliatePage() {
  useEffect(() => {
    window.location.href = "https://app.kloudboard.com/affiliate";
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center space-y-4">
        <Skeleton className="h-8 w-48 mx-auto" />
        <Skeleton className="h-4 w-64 mx-auto" />
      </div>
    </div>
  );
}
