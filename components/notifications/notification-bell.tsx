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
import { normalCall } from "@/lib/axios";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { getAudioVolume } from "@/lib/notifications/notification-helpers";

export function NotificationBell() {
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [preferences, setPreferences] =
    useState<NotificationPreferences | null>(null);
  const supabase = createClient();

  const playNotificationSound = () => {
    try {
      if (!preferences?.audio_enabled) {
        return;
      }

      const audio = new Audio("/chatsound.mp3");
      audio.volume = getAudioVolume(preferences);

      audio
        .play()
        .catch(() => {
          const audioContext = new (window.AudioContext ||
            (window as any).webkitAudioContext)();
          const oscillator = audioContext.createOscillator();
          const gainNode = audioContext.createGain();

          oscillator.connect(gainNode);
          gainNode.connect(audioContext.destination);

          oscillator.frequency.value = 800;
          oscillator.type = "sine";

          gainNode.gain.setValueAtTime(0, audioContext.currentTime);
          gainNode.gain.linearRampToValueAtTime(
            0.3,
            audioContext.currentTime + 0.01
          );
          gainNode.gain.exponentialRampToValueAtTime(
            0.01,
            audioContext.currentTime + 0.3
          );

          oscillator.start(audioContext.currentTime);
          oscillator.stop(audioContext.currentTime + 0.3);
        });
    } catch {}
  };

  const fetchUnreadCount = async (playSound = false) => {
    try {
      const response = await fetch("/api/notifications/unread-count");

      if (response.status === 404) {
        setUnreadCount(0);
        return;
      }

      if (response.ok) {
        const data = await response.json();
        const newCount = data.count;

        if (playSound && newCount > unreadCount) {
          try {
            const prefsResponse = await normalCall.get("/notifications/preferences");
            const freshPrefs = prefsResponse.data.preferences;

            if (freshPrefs?.audio_enabled) {
              const audio = new Audio("/chatsound.mp3");
              // Use helper function to properly handle volume, including 0
              audio.volume = getAudioVolume(freshPrefs);
              audio.play().catch(() => {});
            }
          } catch {}
        }

        setUnreadCount(newCount);
      }
    } catch {
      setUnreadCount(0);
    }
  };

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const response = await normalCall.get("/notifications/preferences");

        if (response.status === 404) {
          setPreferences(null);
          return;
        }

        if (response.status === 200) {
          setPreferences(response.data.preferences);
        }
      } catch {
        setPreferences(null);
      }
    };
    loadPreferences();
  }, []);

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
