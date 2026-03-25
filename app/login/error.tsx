"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function LoginError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Login page error]", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-white px-4">
      <div className="max-w-md w-full text-center space-y-6">
        <h1 className="text-xl font-semibold text-gray-900">
          Something went wrong
        </h1>
        <p className="text-gray-600">
          We couldn&apos;t load the sign-in page. This is often due to a
          temporary configuration or network issue.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button onClick={reset} variant="default">
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Go home</Link>
          </Button>
        </div>
        <p className="text-sm text-gray-500">
          If this keeps happening, check that your environment variables (e.g.{" "}
          <code className="bg-gray-100 px-1 rounded">
            NEXT_PUBLIC_SUPABASE_URL
          </code>
          ,{" "}
          <code className="bg-gray-100 px-1 rounded">
            NEXT_PUBLIC_SUPABASE_ANON_KEY
          </code>
          ) are set in production.
        </p>
      </div>
    </div>
  );
}
