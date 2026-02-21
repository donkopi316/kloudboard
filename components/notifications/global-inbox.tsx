"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { Inbox, Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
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

const WHATS_NEW_STORAGE_KEY = "global-inbox-whats-new-read";

export type WhatsNewItem = {
    id: string;
    title: string;
    description: string;
    publishedAt: string;
    imageUrl?: string;
};

/** What's new items are always shown; read state is local only and never removes items. */
const WHATS_NEW_ITEMS: WhatsNewItem[] = [
    {
        id: "dashboard-preview",
        title: "Your dashboard",
        description: "Overview of your dashboard with analytics, inbox, and platform performance.",
        publishedAt: new Date().toISOString(),
        imageUrl: "/og-image.png",
    },
    // {
    //     id: "cross-project-ref",
    //     title: "Cross-project referencing is here",
    //     description: "Reuse code, components, and features across projects in your workspace.",
    //     publishedAt: new Date(Date.now() - 15 * 60 * 60 * 1000).toISOString(),
    // },
    {
        id: "slack-connector",
        title: "Update Kloudboard to the latest version",
        description: "update to the latest version to get the best experience.",
        publishedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        imageUrl: "/dashboard.png",
    },
    {
        id: "latest-update",
        title: "Latest product update",
        description: "Take a look at all the latest improvements and new features.",
        publishedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    },
];

function getWhatsNewReadIds(userId: string | undefined): Set<string> {
    if (typeof window === "undefined" || !userId) return new Set();
    try {
        const raw = localStorage.getItem(`${WHATS_NEW_STORAGE_KEY}-${userId}`);
        if (!raw) return new Set();
        const arr = JSON.parse(raw) as string[];
        return new Set(Array.isArray(arr) ? arr : []);
    } catch {
        return new Set();
    }
}

function persistWhatsNewReadIds(userId: string | undefined, ids: Set<string>) {
    if (typeof window === "undefined" || !userId) return;
    try {
        localStorage.setItem(`${WHATS_NEW_STORAGE_KEY}-${userId}`, JSON.stringify([...ids]));
    } catch { }
}

export function GlobalInbox() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
    const [activeTab, setActiveTab] = useState<InboxTab>("inbox");
    const [whatsNewReadIds, setWhatsNewReadIds] = useState<Set<string>>(() => new Set());
    const supabase = createClient();
    const { user } = useAuth();

    const userId = user?.id ?? (user as { user?: { id?: string } })?.user?.id;

    useEffect(() => {
        setWhatsNewReadIds(getWhatsNewReadIds(userId));
    }, [userId]);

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

    const markWhatsNewAsRead = (id: string) => {
        setWhatsNewReadIds((prev) => {
            const next = new Set(prev);
            next.add(id);
            persistWhatsNewReadIds(userId, next);
            return next;
        });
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
    const visibleUnreadNotifications = useMemo(
        () => visibleNotifications.filter((n) => !n.read),
        [visibleNotifications]
    );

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

                <div className="h-[400px] overflow-y-auto overflow-x-hidden scrollbar-thin">
                    {activeTab === "inbox" ? (
                        <>
                            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                                {visibleUnreadCount > 0 && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={markAllAsRead}
                                        className="h-8 gap-1.5 text-xs text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                                    >
                                        <Check className="h-3.5 w-3.5" />
                                        Mark all as read
                                    </Button>
                                )}
                            </div>
                            {visibleUnreadNotifications.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                                    <div className="h-10 w-10 rounded-full bg-gray-50 flex items-center justify-center mb-3">
                                        <Bell className="h-5 w-5 text-gray-300" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-400">No notifications yet</p>
                                    <p className="text-xs text-gray-300 mt-1">You&apos;re all caught up!</p>
                                </div>
                            ) : (
                                <div>
                                    {visibleUnreadNotifications.map((notification) => (
                                        <div
                                            key={notification.id}
                                            role="button"
                                            tabIndex={0}
                                            className={cn(
                                                "flex items-start gap-3 px-4 py-3 transition-colors cursor-pointer bg-white hover:bg-gray-100"
                                            )}
                                            onClick={() => markAsRead(notification.id)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    markAsRead(notification.id);
                                                }
                                            }}
                                        >
                                            <div className="w-2 shrink-0 pt-[5px] flex justify-center">
                                                <div className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-[13px] text-gray-900 truncate font-medium">
                                                    {notification.title}
                                                </p>
                                                <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">
                                                    {notification.message}
                                                </p>
                                                <p className="text-[10px] text-gray-300 mt-1.5">
                                                    {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    ) : (
                        <div>
                            {WHATS_NEW_ITEMS.map((item, index) => {
                                const isRead = whatsNewReadIds.has(item.id);
                                const isTopmost = index === 0;
                                return (
                                    <div
                                        key={item.id}
                                        role="button"
                                        tabIndex={0}
                                        className="flex items-start gap-3 px-4 py-3 transition-colors cursor-pointer hover:bg-gray-100"
                                        onClick={() => markWhatsNewAsRead(item.id)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                markWhatsNewAsRead(item.id);
                                            }
                                        }}
                                    >
                                        <div className="w-2 shrink-0 pt-[5px] flex justify-center">
                                            {!isRead && (
                                                <div className="h-2 w-2 rounded-full bg-[#2563EB]" aria-hidden />
                                            )}
                                        </div>
                                        <div className={cn("flex-1 min-w-0", !isTopmost && item.imageUrl && "flex gap-3 items-start")}>
                                            <div className="min-w-0 flex-1">
                                                {!isRead && <span className="sr-only">Unread. </span>}
                                                <p className={cn("text-[15px] text-gray-900 truncate", !isRead && "font-medium")}>
                                                    {item.title}
                                                </p>
                                                <p className="text-xs text-gray-500 mt-0.5 line-clamp-2 leading-relaxed">
                                                    {item.description}
                                                </p>
                                                <p className="text-[10px] text-gray-300 mt-1.5">
                                                    {formatDistanceToNow(new Date(item.publishedAt), { addSuffix: true })}
                                                </p>
                                            </div>
                                            {isTopmost && item.imageUrl && (
                                                <img
                                                    src={item.imageUrl}
                                                    alt=""
                                                    className="w-full rounded-md border border-gray-100 object-cover max-h-56 mt-2"
                                                />
                                            )}
                                            {!isTopmost && item.imageUrl && (
                                                <img
                                                    src={item.imageUrl}
                                                    alt=""
                                                    className="w-24 h-16 shrink-0 rounded-md border border-gray-100 object-cover"
                                                />
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
