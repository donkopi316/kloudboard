"use client";

import { useState, useEffect, useRef } from "react";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createClient } from "@/lib/supabase/client";
import { Notification, } from "@/lib/types/notification.types";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { shouldPlayAudio, shouldShowNotification, playChatSound } from "@/lib/notifications/notification-helpers";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";

export function GlobalInbox() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
    const supabase = createClient();
    const { user } = useAuth();
    const { toast } = useToast();

    const fetchPreferences = async () => {
        try {
            const { data, error } = await supabase
                .from('notification_preferences')
                .select('*')
                .single();

            if (!error && data) {
                setPreferences(data);
            }
        } catch {}
    };

    const fetchNotifications = async () => {
        try {
            if (!user?.user?.id) return;

            const { data, error } = await supabase
                .from('notifications')
                .select('*')
                .eq('user_id', user.user.id)
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) throw error;

            const filteredData = (data as Notification[]).filter(n =>
                !['comment_mention', 'reply', 'thread'].includes(n.type)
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
            if (!user?.user?.id) return;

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
                        filter: `user_id=eq.${user.user.id}`
                    },
                    async (payload) => {
                        await fetchNotifications();

                        const newNotification = payload.new as Notification;
                        const prefs = preferencesRef.current;
                        if (shouldPlayAudio(newNotification.type, prefs)) {
                            playChatSound(prefs);
                        }
                        if (shouldShowNotification(newNotification.type, prefs)) {
                            toast({
                                title: newNotification.title,
                                description: newNotification.message,
                            });
                        }
                    }
                )
                .subscribe();
        };

        setupRealtime();

        return () => {
            if (channel) supabase.removeChannel(channel);
        };
    }, [user, supabase]);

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
            if (!user?.user?.id) return;

            const { error } = await supabase
                .from('notifications')
                .update({ read: true })
                .eq('user_id', user.user.id)
                .eq('read', false);

            if (error) throw error;

            setNotifications(prev => prev.map(n => ({ ...n, read: true })));
            setUnreadCount(0);
        } catch {}
    };

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative text-gray-500 hover:text-gray-700">
                    <Inbox className="h-5 w-5" />
                    {unreadCount > 0 && (
                        <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="end">
                <div className="flex items-center justify-between px-4 py-3 border-b">
                    <h4 className="font-semibold text-sm">Inbox</h4>
                    {unreadCount > 0 && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={markAllAsRead}
                            className="h-auto p-0 text-xs text-primary hover:text-primary/80 hover:bg-transparent"
                        >
                            Mark all read
                        </Button>
                    )}
                </div>
                <ScrollArea className="h-[400px]">
                    {notifications.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-32 text-center px-4">
                            <p className="text-sm text-gray-500">No notifications yet</p>
                        </div>
                    ) : (
                        <div className="divide-y">
                            {notifications.map((notification) => (
                                <div
                                    key={notification.id}
                                    className={cn(
                                        "p-4 hover:bg-gray-50 transition-colors cursor-pointer",
                                        !notification.read && "bg-primary/5"
                                    )}
                                    onClick={() => !notification.read && markAsRead(notification.id)}
                                >
                                    <div className="flex gap-3">
                                        <div className="flex-1 min-w-0">
                                            <p className={cn("text-sm text-gray-900", !notification.read && "font-medium")}>
                                                {notification.title}
                                            </p>
                                            <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                                                {notification.message}
                                            </p>
                                            <p className="text-[10px] text-gray-400 mt-2">
                                                {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                                            </p>
                                        </div>
                                        {!notification.read && (
                                            <div className="flex-shrink-0">
                                                <div className="h-2 w-2 rounded-full bg-primary" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </ScrollArea>
            </PopoverContent>
        </Popover>
    );
}
