import { useEffect } from "react";
import { useRouter } from "next/router";

export default function AuthCodeErrorPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/login?mode=signup&error=auth_code_error");
  }, [router]);

  return (
    <div style={{ padding: "24px", fontFamily: "sans-serif" }}>
      Authentication link is invalid or expired. Redirecting to login...
    </div>
  );
}
