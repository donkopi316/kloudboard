"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { ReactNode } from "react";
import { useAuth } from "@/contexts/auth-context";

interface DashboardButtonProps {
  children: ReactNode;
  className?: string;
  size?: "default" | "sm" | "lg" | "icon";
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
}

export function DashboardButton({ children, className, size, variant }: DashboardButtonProps) {
  const router = useRouter();
  const supabase = createClient();
  const { user } = useAuth();

  const handleClick = async () => {
    if (!user) {
      router.push("/login");
      return;
    }

    router.push("/dashboard");
  };

  return (
    <Button 
      onClick={handleClick}
      className={className}
      size={size}
      variant={variant}
    >
      {children}
    </Button>
  );
}
