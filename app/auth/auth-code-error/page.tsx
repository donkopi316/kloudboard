"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import Link from "next/link";

export default function AuthCodeErrorPage() {
  const router = useRouter();

  useEffect(() => {
    console.error("Auth code error - user redirected to error page");
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center">
            <AlertCircle className="h-6 w-6 text-destructive" />
          </div>
          <CardTitle className="text-2xl">Authentication Error</CardTitle>
          <CardDescription>
            We couldn&apos;t complete your authentication
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-muted-foreground space-y-2">
            <p>This could happen for several reasons:</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>The verification link has expired</li>
              <li>The link has already been used</li>
              <li>The link was copied incorrectly</li>
              <li>There was a network issue during authentication</li>
            </ul>
          </div>
          <div className="p-4 rounded-lg bg-muted">
            <p className="text-sm font-medium mb-2">What to do next:</p>
            <ol className="list-decimal list-inside space-y-1 text-sm text-muted-foreground ml-2">
              <li>Try signing up again with your email</li>
              <li>Check your spam folder for the verification email</li>
              <li>Make sure to click the link within 24 hours</li>
              <li>Contact support if the issue persists</li>
            </ol>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col gap-2">
          <Button
            onClick={() => router.push("/login?mode=signup")}
            className="w-full"
          >
            Try Signing Up Again
          </Button>
          <Button
            variant="outline"
            onClick={() => router.push("/login")}
            className="w-full"
          >
            Back to Login
          </Button>
          <Link
            href="/contact"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors text-center mt-2"
          >
            Need help? Contact support
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
