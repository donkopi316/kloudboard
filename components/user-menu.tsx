"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { clearPendingRequests } from "@/lib/axios";
import { removeAccessToken } from "@/lib/utils/token";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { User, Settings, LogOut, PanelLeft, Check } from "lucide-react";
import { getUserInitials } from "@/lib/utils/user";

interface UserMenuProps {
  userEmail: string;
  userName?: string;
  userAvatarUrl?: string;
}

type SidebarMode = "collapsed" | "hover" | "expanded";

export function UserMenu({ userEmail, userName, userAvatarUrl }: UserMenuProps) {
  const router = useRouter();
  const supabase = createClient();
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>("hover");

  useEffect(() => {
    const savedMode = localStorage.getItem("sidebarMode") as SidebarMode;
    if (savedMode) {
      setSidebarMode(savedMode);
    }
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    removeAccessToken();
    clearPendingRequests();
    router.push("/");
  };

  const setSidebarModeAndSave = (mode: SidebarMode) => {
    setSidebarMode(mode);
    localStorage.setItem("sidebarMode", mode);
    window.dispatchEvent(new CustomEvent("sidebarModeChange", { detail: mode }));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <Avatar className="h-8 w-8">
            <AvatarImage src={userAvatarUrl || undefined} />
            <AvatarFallback className="bg-primary text-primary-foreground text-sm">
              {getUserInitials(userName || userEmail)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{userName || userEmail}</p>
            {userName && <p className="text-xs leading-none text-muted-foreground truncate">{userEmail}</p>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard" className="cursor-pointer font-medium">
            <User className="mr-2 h-4 w-4" />
            Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/account" className="cursor-pointer font-medium">
            <Settings className="mr-2 h-4 w-4" />
            Account Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="font-medium">
            <PanelLeft className="mr-2 h-4 w-4" />
            Sidebar
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem onClick={() => setSidebarModeAndSave("expanded")} className="font-medium">
              <span className="flex items-center justify-between w-full">
                Expanded
                {sidebarMode === "expanded" && <Check className="h-4 w-4" />}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setSidebarModeAndSave("collapsed")} className="font-medium">
              <span className="flex items-center justify-between w-full">
                Collapsed
                {sidebarMode === "collapsed" && <Check className="h-4 w-4" />}
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setSidebarModeAndSave("hover")} className="font-medium">
              <span className="flex items-center justify-between w-full">
                Expand on hover
                {sidebarMode === "hover" && <Check className="h-4 w-4" />}
              </span>
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-red-500 font-medium focus:text-red-600">
          <LogOut className="mr-2 h-4 w-4" />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
