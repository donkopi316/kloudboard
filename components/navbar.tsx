"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { LogOut, Settings, User, Gift, Menu } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";

function DashboardButtonNav() {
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
    <button 
      onClick={handleClick}
      className="h-10 px-5 text-sm font-medium bg-green-500 hover:bg-green-600 text-white rounded-full transition-colors"
    >
      Dashboard
    </button>
  );
}

export function Navbar() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const supabase = createClient();
  const { user: authUser } = useAuth();

  useEffect(() => {
    if (authUser) {
      setUser(authUser);
      setLoading(false);
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  };

  if (loading) {
    return (
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50 h-16">
        <div className="max-w-7xl mx-auto px-6 h-full">
          <div className="flex h-full items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5">
              <Image 
                src="/logo.png" 
                alt="kloudboard" 
                width={32} 
                height={32}
                className="object-contain"
              />
              <span className="text-lg font-semibold text-gray-900">kloudboard</span>
            </Link>
          </div>
        </div>
      </nav>
    );
  }

  return (
    <nav className="bg-white border-b border-gray-100 sticky top-0 z-50 h-16">
      <div className="max-w-7xl mx-auto px-6 h-full">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-10">
            <Link href="/" className="flex items-center gap-2.5">
              <Image 
                src="/logo.png" 
                alt="kloudboard" 
                width={32} 
                height={32}
                className="object-contain"
              />
              <span className="text-lg font-semibold text-gray-900">kloudboard</span>
            </Link>
            <div className="hidden md:flex items-center gap-8">
              <Link href="/pricing" className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
                Pricing
              </Link>
              <Link href="/affiliate" className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
                Affiliates
              </Link>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <DashboardButtonNav />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="rounded-full h-9 w-9 p-0 hover:ring-2 hover:ring-gray-200 transition-all">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-gray-900 text-white text-sm font-medium">
                          {user.email?.[0].toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">{user.email}</p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/dashboard" className="cursor-pointer">
                        <User className="mr-2 h-4 w-4" />
                        Dashboard
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/dashboard/account" className="cursor-pointer">
                        <Settings className="mr-2 h-4 w-4" />
                        Account Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-destructive">
                      <LogOut className="mr-2 h-4 w-4" />
                      Logout
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <>
                <Link href="/login">
                  <button className="h-10 px-5 text-sm font-medium text-gray-700 hover:text-gray-900 transition-colors">
                    Log in
                  </button>
                </Link>
                <Link href="/login?mode=signup">
                  <button className="h-10 px-5 text-sm font-medium bg-green-500 hover:bg-green-600 text-white rounded-full transition-colors">
                    Register
                  </button>
                </Link>
              </>
            )}
          </div>

          <Sheet>
            <SheetTrigger asChild className="md:hidden">
              <button className="h-10 w-10 flex items-center justify-center text-gray-600 hover:text-gray-900">
                <Menu className="h-5 w-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 bg-white">
              <SheetHeader>
                <SheetTitle className="text-left">Menu</SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-1 mt-6">
                <Link href="/pricing" className="text-sm font-medium text-gray-700 hover:text-gray-900 py-3 border-b border-gray-100">
                  Pricing
                </Link>
                <Link href="/affiliate" className="text-sm font-medium text-gray-700 hover:text-gray-900 py-3 border-b border-gray-100">
                  Affiliates
                </Link>
                
                {user ? (
                  <div className="pt-4 mt-4">
                    <p className="text-xs text-gray-500 mb-4">{user.email}</p>
                    <div className="flex flex-col gap-3">
                      <DashboardButtonNav />
                      <Link href="/dashboard/account">
                        <button className="w-full text-left text-sm font-medium text-gray-700 hover:text-gray-900 py-2">
                          Account Settings
                        </button>
                      </Link>
                      <button 
                        className="w-full text-left text-sm font-medium text-red-600 hover:text-red-700 py-2"
                        onClick={handleSignOut}
                      >
                        Log out
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 pt-6 mt-4">
                    <Link href="/login">
                      <button className="w-full h-10 text-sm font-medium text-gray-700 border border-gray-200 rounded-full hover:bg-gray-50 transition-colors">
                        Log in
                      </button>
                    </Link>
                    <Link href="/login?mode=signup">
                      <button className="w-full h-10 text-sm font-medium bg-green-500 hover:bg-green-600 text-white rounded-full transition-colors">
                        Register
                      </button>
                    </Link>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}
