"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCheck, Users, ClipboardList, CheckCircle, MessageSquare, Clock, Megaphone, Bell, Image, Reply } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { apiFetch } from "@/lib/api-client";
import { Notification } from "@/lib/types/notification.types";
import { formatDistanceToNow } from "date-fns";

interface NotificationCenterProps {
  onCountChange?: (count: number) => void;
}

export function NotificationCenter({ onCountChange }: NotificationCenterProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'unread' | 'read'>('unread');
  const router = useRouter();

  const fetchNotifications = async () => {
    try {
      const response = await apiFetch('/api/notifications');
      if (response.ok) {
        const data = await response.json();
        setNotifications(data.notifications);
        const unreadCount = data.notifications.filter((n: Notification) => !n.read).length;
        onCountChange?.(unreadCount);
      }
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const markAsRead = async (notificationId: string) => {
    try {
      const response = await apiFetch('/api/notifications/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      });

      if (response.ok) {
        setNotifications(prev =>
          prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
        );

        const unreadCount = notifications.filter(n => n.id !== notificationId && !n.read).length;
        onCountChange?.(unreadCount);
      }
    } catch {
      // Network error — notification stays unread, no user-facing impact
    }
  };

  const markAllAsRead = async () => {
    try {
      const response = await apiFetch('/api/notifications/mark-all-read', {
        method: 'POST',
      });

      if (response.ok) {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        onCountChange?.(0);
      }
    } catch {}
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.read) {
      markAsRead(notification.id);
    }
    
    if (notification.link) {
      router.push(notification.link);
    }
  };

  const getNotificationIcon = (type: string) => {
    const iconClass = "h-5 w-5";
    
    switch (type) {
      case 'project_invitation':
        return <Users className={iconClass} />;
      case 'task_assigned':
        return <ClipboardList className={iconClass} />;
      case 'task_completed':
        return <CheckCircle className={iconClass} />;
      case 'comment_mention':
        return <MessageSquare className={iconClass} />;
      case 'deadline_reminder':
        return <Clock className={iconClass} />;
      case 'project_update':
        return <Megaphone className={iconClass} />;
      case 'system_announcement':
        return <Megaphone className={iconClass} />;
      case 'file_review':
      case 'image_review':
        return <Image className={iconClass} />;
      case 'review_reply':
        return <Reply className={iconClass} />;
      default:
        return <Bell className={iconClass} />;
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-center">
        <div className="animate-pulse">Loading notifications...</div>
      </div>
    );
  }

  const filteredNotifications = notifications.filter(n => 
    activeTab === 'unread' ? !n.read : n.read
  );

  const unreadCount = notifications.filter(n => !n.read).length;
  const readCount = notifications.filter(n => n.read).length;

  return (
    <div className="flex flex-col h-[500px]">
      {}
      {activeTab === 'unread' && unreadCount > 0 && (
        <div className="flex items-center justify-end px-6 py-3 border-b">
          <Button
            variant="ghost"
            size="sm"
            onClick={markAllAsRead}
            className="text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-50"
          >
            <CheckCheck className="h-4 w-4 mr-1" />
            Mark all read
          </Button>
        </div>
      )}

      {}
      <div className="flex border-b">
        <button
          onClick={() => setActiveTab('unread')}
          className={`flex-1 px-6 py-3 text-sm font-medium transition-colors relative ${
            activeTab === 'unread'
              ? 'text-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Unread
          {unreadCount > 0 && (
            <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-700">
              {unreadCount}
            </span>
          )}
          {activeTab === 'unread' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('read')}
          className={`flex-1 px-6 py-3 text-sm font-medium transition-colors relative ${
            activeTab === 'read'
              ? 'text-blue-600'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Read
          {readCount > 0 && (
            <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-gray-100 text-gray-600">
              {readCount}
            </span>
          )}
          {activeTab === 'read' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
          )}
        </button>
      </div>

      {}
      <ScrollArea className="flex-1">
        {filteredNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            {activeTab === 'unread' ? (
              <>
                {}
                <div className="relative mb-4">
                  <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center">
                    <svg
                      className="w-10 h-10 text-blue-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                      />
                    </svg>
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center border-2 border-white">
                    <svg
                      className="w-4 h-4 text-white"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={3}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-1">
                  You're all caught up
                </h3>
                <p className="text-sm text-gray-500">
                  Looks like you don't have any unread notifications
                </p>
              </>
            ) : (
              <>
                {}
                <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center mb-4">
                  <svg
                    className="w-10 h-10 text-blue-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                    />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-1">
                  No read notifications
                </h3>
                <p className="text-sm text-gray-500">
                  Notifications you've read will appear here
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="divide-y">
            {filteredNotifications.map((notification) => (
              <div
                key={notification.id}
                className={`group relative p-4 hover:bg-gray-50 transition-colors cursor-pointer ${
                  !notification.read ? 'bg-blue-50/50' : ''
                }`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="flex gap-3">
                  <div className="flex-shrink-0 mt-0.5 text-gray-600">
                    {getNotificationIcon(notification.type)}
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className={`text-sm font-medium ${!notification.read ? 'text-gray-900' : 'text-gray-700'}`}>
                        {notification.title}
                      </h4>
                      {!notification.read && (
                        <div className="w-2 h-2 rounded-full bg-blue-600 flex-shrink-0 mt-1" />
                      )}
                    </div>
                    
                    <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                      {notification.message}
                    </p>
                    
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs text-gray-400">
                        {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                      </span>
                      
                      {!notification.read && (
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsRead(notification.id);
                            }}
                            className="h-7 px-2 text-xs hover:bg-blue-50 hover:text-blue-600"
                          >
                            <Check className="h-3.5 w-3.5 mr-1" />
                            Mark read
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
