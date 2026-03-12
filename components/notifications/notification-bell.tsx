"use client";

import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { NotificationCenter } from "./notification-center";
import { createClient } from "@/lib/supabase/client";
import { playChatSound, hasAnyChatSoundEnabled } from "@/lib/notifications/notification-helpers";
import { useNotificationPreferences } from "@/hooks/use-notification-preferences";

export function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const supabase = createClient();
  const { data: preferences } = useNotificationPreferences();

  const fetchUnreadCount = async (playSound = false) => {
    try {
      const response = await fetch("/api/notifications/unread-count");

      if (response.status === 404) {
        setUnreadCount(0);
        return;
      }

      if (response.ok) {
        const data = await response.json();
        const newCount = data.unreadCount ?? data.count ?? 0;

        if (
          playSound &&
          newCount > unreadCount &&
          preferences &&
          hasAnyChatSoundEnabled(preferences)
        ) {
          console.log("[Sound] NotificationBell: playing (unread count increased)");
          playChatSound(preferences, { forChat: true });
        }

        setUnreadCount(newCount);
      }
    } catch {
      setUnreadCount(0);
    }
  };

  useEffect(() => {
    fetchUnreadCount(false);

    let channel: any;

    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        channel = supabase
          .channel("notifications-" + data.user.id)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "notifications",
              filter: `user_id=eq.${data.user.id}`,
            },
            () => {
              fetchUnreadCount(true);
            }
          )
          .subscribe();
      }
    });

    const interval = setInterval(() => fetchUnreadCount(false), 30000);

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
      clearInterval(interval);
    };
  }, []);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      fetchUnreadCount();
    }
  };

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5 text-gray-600" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-blue-600 text-[10px] font-semibold text-white flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[400px] p-0" align="end" sideOffset={8}>
        <NotificationCenter onCountChange={setUnreadCount} />
      </PopoverContent>
    </Popover>
  );
}
