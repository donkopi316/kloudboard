"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Inbox, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createClient } from "@/lib/supabase/client";
import { Notification } from "@/lib/types/notification.types";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import {
    shouldPlayAudio,
    shouldShowNotification,
    playChatSound,
    getNotificationCategory,
} from "@/lib/notifications/notification-helpers";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { useAuth } from "@/contexts/auth-context";

type InboxTab = "inbox" | "whats-new";

export function GlobalInbox() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
    const [activeTab, setActiveTab] = useState<InboxTab>("inbox");
    const supabase = createClient();
    const { user } = useAuth();

    const fetchPreferences = async () => {
        try {
            const { data, error } = await supabase
                .from('notification_preferences')
                .select('*')
                .single();

            if (!error && data) {
                setPreferences(data);
            }
        } catch { }
    };

    const userId = user?.id ?? (user as { user?: { id?: string } })?.user?.id;

    const fetchNotifications = async () => {
        try {
            if (!userId) return;

            const { data, error } = await supabase
                .from('notifications')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) throw error;

            const filteredData = (data as Notification[]).filter(n =>
                !['comment_mention', 'reply', 'thread', 'payment_request'].includes(n.type)
            );

            setNotifications(filteredData);
            setUnreadCount(filteredData.filter(n => !n.read).length);
        } catch {
            setNotifications([]);
            setUnreadCount(0);
        } finally {
            setLoading(false);
        }
    };

    const preferencesRef = useRef<NotificationPreferences | null>(null);

    useEffect(() => {
        preferencesRef.current = preferences;
    }, [preferences]);

    useEffect(() => {
        let channel: any;

        const setupRealtime = async () => {
            if (!userId) return;

            await fetchNotifications();
            await fetchPreferences();

            channel = supabase
                .channel('global-inbox')
                .on(
                    'postgres_changes',
                    {
                        event: 'INSERT',
                        schema: 'public',
                        table: 'notifications',
                        filter: `user_id=eq.${userId}`
                    },
                    async (payload) => {
                        await fetchNotifications();

                        const newNotification = payload.new as Notification;
                        if (shouldPlayAudio(newNotification.type, preferencesRef.current)) {
                            const isChat = getNotificationCategory(newNotification.type) === 'chat';
                            console.log("[Sound] GlobalInbox: playing", { type: newNotification.type, isChat });
                            playChatSound(preferencesRef.current, { forChat: isChat });
                        }
                    }
                )
                .subscribe();
        };

        setupRealtime();

        return () => {
            if (channel) supabase.removeChannel(channel);
        };
    }, [userId, supabase]);

    const markAsRead = async (id: string) => {
        try {
            const { error } = await supabase
                .from('notifications')
                .update({ read: true })
                .eq('id', id);

            if (error) throw error;

            setNotifications(prev =>
                prev.map(n => n.id === id ? { ...n, read: true } : n)
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch {
        }
    };

    const markAllAsRead = async () => {
        try {
            if (!userId) return;

            const { error } = await supabase
                .from('notifications')
                .update({ read: true })
                .eq('user_id', userId)
                .eq('read', false);

            if (error) throw error;

            setNotifications(prev => prev.map(n => ({ ...n, read: true })));
            setUnreadCount(0);
        } catch { }
    };

    // Only show notifications the user has enabled in their preferences
    const visibleNotifications = useMemo(
        () =>
            notifications.filter((n) =>
                shouldShowNotification(n.type, preferences)
            ),
        [notifications, preferences]
    );
    const visibleUnreadCount = visibleNotifications.filter((n) => !n.read).length;

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative h-8 w-8 text-gray-500 hover:text-gray-700">
                    <Inbox className="h-4 w-4" />
                    {visibleUnreadCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#2563EB] ring-2 ring-white" />
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[380px] p-0 z-50 rounded-xl shadow-lg border border-gray-200/80" align="end" sideOffset={8}>
                {/* Tabs: Inbox | What's new */}
                <div className="flex border-b border-gray-100">
                    <button
                        type="button"
                        onClick={() => setActiveTab("inbox")}
                        className={cn(
                            "flex-1 px-4 py-3 text-[13px] font-medium transition-colors",
                            activeTab === "inbox"
                                ? "text-gray-900 bg-gray-50/80 border-b-2 border-gray-900"
                                : "text-gray-500 hover:text-gray-700 hover:bg-gray-50/50"
                        )}
                    >
                        Inbox
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("whats-new")}
                        className={cn(
                            "flex-1 px-4 py-3 text-[13px] font-medium transition-colors",
                            activeTab === "whats-new"
                                ? "text-gray-900 bg-gray-50/80 border-b-2 border-gray-900"
                                : "text-gray-500 hover:text-gray-700 hover:bg-gray-50/50"
                        )}
                    >
                        What&apos;s new
                    </button>
                </div>

                <ScrollArea className="h-[400px]">
                    {activeTab === "inbox" ? (
                        <>
                            <div className="flex items-center justify-between px-4 py-2">
                                {visibleUnreadCount > 0 && (
                                    <button
                                        onClick={markAllAsRead}
                                        className="text-[11px] text-gray-400 hover:text-gray-600 transition-colors"
                                    >
                                        Mark all read
                                    </button>
                                )}
                            </div>
                            {visibleNotifications.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                                    <div className="h-10 w-10 rounded-full bg-gray-50 flex items-center justify-center mb-3">
                                        <Bell className="h-5 w-5 text-gray-300" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-400">No notifications yet</p>
                                    <p className="text-xs text-gray-300 mt-1">We&apos;ll let you know when something arrives</p>
                                </div>
                            ) : (
                                <div>
                                    {visibleNotifications.map((notification) => (
                                        <div
                                            key={notification.id}
                                            className={cn(
                                                "px-4 py-3 hover:bg-gray-50/80 transition-colors cursor-pointer",
                                                !notification.read && "bg-blue-50/30"
                                            )}
                                            onClick={() => !notification.read && markAsRead(notification.id)}
                                        >
                                            <div className="flex gap-3">
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <p className={cn("text-[13px] text-gray-900 truncate", !notification.read && "font-medium")}>
                                                            {notification.title}
                                                        </p>
                                                        {!notification.read && (
                                                            <div className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">
                                                        {notification.message}
                                                    </p>
                                                    <p className="text-[10px] text-gray-300 mt-1.5">
                                                        {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                            <p className="text-sm font-medium text-gray-400">No updates yet</p>
                            <p className="text-xs text-gray-300 mt-1">Check back later for the latest news</p>
                        </div>
                    )}
                </ScrollArea>
            </PopoverContent>
        </Popover>
    );
}
