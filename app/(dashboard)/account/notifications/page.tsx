"use client";

import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Volume2,
  Mail,
  Loader2,
  MessageSquare,
  Bell,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { NotificationsSkeleton } from "@/components/skeletons/account-skeleton";
import { apiFetch } from "@/lib/api-client";
import { requestNotificationPermission } from "@/lib/notifications/browser-notifications";
import { useNotificationPreferences } from "@/hooks/use-notification-preferences";

export default function NotificationSettingsPage() {
  const queryClient = useQueryClient();
  const {
    data: serverPreferences,
    isLoading: loadingPreferences,
  } = useNotificationPreferences();

  const [preferences, setPreferences] =
    useState<NotificationPreferences | null>(null);
  const [originalPreferences, setOriginalPreferences] =
    useState<NotificationPreferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const hasUnsavedChangesRef = useRef(false);
  hasUnsavedChangesRef.current = hasUnsavedChanges;
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  // Initialize editable preferences from the shared React Query cache exactly
  // once per mount. This avoids duplicate `/notifications/preferences` calls
  // when other components also use `useNotificationPreferences`.
  useEffect(() => {
    if (loadingPreferences) return;
    if (preferences !== null || originalPreferences !== null) return;

    const defaults = getDefaultPreferences();
    const server = serverPreferences as NotificationPreferences | null;
    const base = server
      ? { ...defaults, ...server, audio_volume: server.audio_volume || defaults.audio_volume }
      : defaults;

    setPreferences(base);
    setOriginalPreferences(base);
    setHasUnsavedChanges(false);
  }, [loadingPreferences, serverPreferences, preferences, originalPreferences]);

  // Browser tab close / refresh protection
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChangesRef.current) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Intercept client-side navigation via link clicks
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (!hasUnsavedChangesRef.current) return;

      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("http") || href.startsWith("#")) return;

      // Same page link, ignore
      if (href === "/account/notifications") return;

      e.preventDefault();
      e.stopPropagation();
      setPendingNavigation(href);
      setShowDiscardDialog(true);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  const getDefaultPreferences = (): NotificationPreferences => ({
    id: '',
    user_id: '',
    chat_audio_preference: 'all',
    chat_audio_all_messages: true,
    chat_audio_replies: true,
    chat_audio_mentions: true,
    chat_audio_starred_channels: true,
    chat_audio_direct_messages: true,
    chat_desktop_enabled: true,
    notif_chat_mentions: true,
    notif_payment_requests: true,
    notif_added_to_card: true,
    notif_deadline_reminders: true,
    notif_system_messages: true,
    notif_payment_confirmations: true,
    notif_meeting_invitations: true,
    notif_task_assignments: true,
    notif_project_updates: true,
    notif_payment_sent: false,
    notif_meeting_added: false,
    email_high_priority: true,
    email_medium_priority: true,
    email_low_priority: false,
    email_digest_frequency: 'daily',
    email_payment_requests: false,
    email_added_to_card: false,
    email_payment_sent: false,
    email_meeting_added: false,
    email_system_announcement: false,
    audio_enabled: true,
    audio_volume: 0.5,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  // Keys allowed by the backend UpdateNotificationPreferencesDto (avoid sending unknown props)
  const ALLOWED_PREFERENCE_KEYS = [
    'chat_audio_preference', 'chat_audio_all_messages', 'chat_audio_replies', 'chat_audio_mentions',
    'chat_audio_starred_channels', 'chat_audio_direct_messages', 'chat_desktop_enabled',
    'notif_chat_mentions', 'notif_payment_requests', 'notif_added_to_card', 'notif_deadline_reminders',
    'notif_system_messages', 'notif_payment_confirmations', 'notif_meeting_invitations',
    'notif_task_assignments', 'notif_project_updates', 'notif_payment_sent', 'notif_meeting_added',
    'email_high_priority', 'email_medium_priority', 'email_low_priority', 'email_digest_frequency',
    'email_payment_requests', 'email_added_to_card', 'email_payment_sent', 'email_meeting_added',
    'email_system_announcement', 'audio_enabled', 'audio_volume',
  ] as const;

  const isNotificationPreferences = (
    value: unknown,
  ): value is NotificationPreferences => {
    return (
      !!value &&
      typeof value === "object" &&
      "user_id" in value
    );
  };

  const savePreferences = async () => {
    if (!preferences) return;

    setSaving(true);
    try {
      const { id, user_id, created_at, updated_at, ...updateData } = preferences;

      const sanitizedData: Record<string, unknown> = {};
      for (const key of ALLOWED_PREFERENCE_KEYS) {
        if (!(key in updateData)) continue;
        const value = (updateData as Record<string, unknown>)[key];
        if (typeof value === 'string' && (value === 'true' || value === 'false')) {
          sanitizedData[key] = value === 'true';
        } else {
          sanitizedData[key] = value;
        }
      }

      const response = await apiFetch("/api/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sanitizedData),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          preferences?: unknown;
          data?: unknown;
        };
        const saved = data.preferences ?? data.data ?? data;
        if (isNotificationPreferences(saved)) {
          const normalized: NotificationPreferences = {
            ...saved,
          };
          setOriginalPreferences(normalized);
          setPreferences(normalized);
          queryClient.setQueryData(
            ["notificationPreferences", "self"],
            normalized,
          );
        }
        setHasUnsavedChanges(false);
        toast({
          title: "Saved",
          description: "Notification preferences updated successfully",
        });
      } else {
        const errBody = await response.json().catch(() => ({})) as { message?: string };
        throw new Error(errBody?.message || `Request failed (${response.status})`);
      }
    } catch (error: any) {
      console.error("Error saving preferences:", error);
      const errorMessage = error?.message || "Failed to save notification preferences";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (originalPreferences) {
      setPreferences({ ...originalPreferences });
      setHasUnsavedChanges(false);
    }
  };

  const updatePreference = (key: keyof NotificationPreferences, value: any) => {
    if (!preferences) return;

    if (key === "chat_desktop_enabled" && value === true) {
      requestNotificationPermission().then((permission) => {
        if (permission === "denied") {
          toast({
            title: "Notifications blocked",
            description: "Allow notifications in your browser settings to see chat alerts when the tab is in the background.",
            variant: "destructive",
          });
        }
      });
    }

    const updatedPreferences = { ...preferences, [key]: value };
    setPreferences(updatedPreferences);
    setHasUnsavedChanges(true);
  };

  const testSound = () => {
    console.log("[Sound] NotificationSettings: test sound (user clicked)");
    const audio = new Audio("/chatsound.mp3");
    audio.volume = preferences?.audio_volume || 0.5;
    audio.play().catch(console.error);
  };

  if (loadingPreferences && !preferences) {
    return <NotificationsSkeleton />;
  }

  if (!preferences) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-gray-900">Notifications</h1>
        <p className="text-sm text-gray-600 mt-1">
          Manage how you receive notifications and alerts
        </p>
      </div>

      {/* Chat Notifications Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm">
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center">
            <MessageSquare className="h-4 w-4 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Chat Notifications</h2>
            <p className="text-xs text-muted-foreground">Configure sound and desktop alerts for chat</p>
          </div>
        </div>

        <div className="border-t border-gray-200 px-6 py-4 space-y-4">
          <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Play sound for</Label>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-900">All messages in all channels</p>
              <p className="text-xs text-muted-foreground">Every message will play a sound (overrides options below)</p>
            </div>
            <Switch
              checked={preferences.chat_audio_all_messages || false}
              onCheckedChange={(checked) => updatePreference("chat_audio_all_messages", checked)}
            />
          </div>

          <Separator />

          <p className="text-xs text-muted-foreground font-medium">Or choose specific types:</p>

          {[
            { key: "chat_audio_replies" as const, label: "Replies to you", desc: "When someone replies to your message" },
            { key: "chat_audio_mentions" as const, label: "@mentions", desc: "When someone @mentions you or your role" },
            { key: "chat_audio_starred_channels" as const, label: "Starred channels", desc: "Messages in channels you've starred" },
            { key: "chat_audio_direct_messages" as const, label: "Direct messages", desc: "Private messages sent directly to you" },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <p className={`text-sm ${preferences.chat_audio_all_messages ? "text-gray-400" : "text-gray-900"}`}>{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Switch
                checked={preferences.chat_audio_all_messages || preferences[key] || false}
                onCheckedChange={(checked) => updatePreference(key, checked)}
                disabled={preferences.chat_audio_all_messages}
              />
            </div>
          ))}

          <Separator />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-900">Desktop Notifications</p>
              <p className="text-xs text-muted-foreground">Show browser notifications for chat messages</p>
            </div>
            <Switch
              checked={preferences.chat_desktop_enabled || false}
              onCheckedChange={(checked) => updatePreference("chat_desktop_enabled", checked)}
            />
          </div>
        </div>
      </div>

      {/* General Notifications Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm">
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center">
            <Bell className="h-4 w-4 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">General Notifications</h2>
            <p className="text-xs text-muted-foreground">Choose which notifications you want to receive</p>
          </div>
        </div>

        <div className="border-t border-gray-200 px-6 py-4 space-y-4">
          {[
            { key: "notif_payment_requests" as const, label: "Payment Requests", desc: "New payment requests (admin)" },
            { key: "notif_added_to_card" as const, label: "Added to Card/Task", desc: "When you're assigned to a task" },
            { key: "notif_deadline_reminders" as const, label: "Deadline Reminders", desc: "Upcoming deadline warnings" },
            { key: "notif_payment_confirmations" as const, label: "Payment Confirmations", desc: "When payment has been sent" },
            { key: "notif_meeting_invitations" as const, label: "Meeting Invitations", desc: "When added to meetings or events" },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-900">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Switch
                checked={preferences[key] || false}
                onCheckedChange={(checked) => updatePreference(key, checked)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Audio Settings Card */}
      <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm">
        <div className="px-6 py-4 flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center">
            <Volume2 className="h-4 w-4 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Audio Settings</h2>
            <p className="text-xs text-muted-foreground">Control notification sound volume</p>
          </div>
        </div>

        <div className="border-t border-gray-200 px-6 py-4 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-900">Enable Sounds</p>
              <p className="text-xs text-muted-foreground">Play sound for notifications</p>
            </div>
            <Switch
              checked={preferences.audio_enabled}
              onCheckedChange={(checked) => updatePreference("audio_enabled", checked)}
            />
          </div>

          {preferences.audio_enabled && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-900">Volume</p>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {Math.round(preferences.audio_volume * 100)}%
                  </span>
                </div>
                <Slider
                  value={[preferences.audio_volume * 100]}
                  onValueChange={([value]: number[]) =>
                    updatePreference("audio_volume", value / 100)
                  }
                  max={100}
                  step={5}
                  className="w-full"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={testSound}
                className="w-full"
              >
                <Volume2 className="h-4 w-4 mr-2" />
                Test Sound
              </Button>
            </>
          )}
        </div>
      </div>

      {/* {(() => {
        const SHOW_EMAIL_NOTIFICATIONS_UI = false;
        if (!SHOW_EMAIL_NOTIFICATIONS_UI) {
          return (
            <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm">
              <div className="px-6 py-4 flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center">
                  <Mail className="h-4 w-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">Email Notifications</h2>
                  <p className="text-xs text-muted-foreground">Control which notifications trigger emails</p>
                </div>
              </div>
              <div className="border-t border-gray-200 px-6 py-4">
                <p className="text-sm text-muted-foreground">
                  Email notification settings are not available at this time. High/medium/low priority toggles and digest frequency (immediate, daily, weekly, never) can be re-enabled in code by setting <code className="text-xs bg-gray-100 px-1 rounded">SHOW_EMAIL_NOTIFICATIONS_UI</code> to <code className="text-xs bg-gray-100 px-1 rounded">true</code> in this component.
                </p>
              </div>
            </div>
          );
        }
        return (
          <div className="border border-gray-200/60 rounded-2xl overflow-hidden bg-white shadow-sm">
            <div className="px-6 py-4 flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-gray-900 flex items-center justify-center">
                <Mail className="h-4 w-4 text-white" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Email Notifications</h2>
                <p className="text-xs text-muted-foreground">Control which notifications trigger emails</p>
              </div>
            </div>

            <div className="border-t border-gray-200 px-6 py-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-900">High Priority</p>
                  <p className="text-xs text-muted-foreground">Payment requests, deadline warnings, mentions</p>
                </div>
                <Switch
                  checked={preferences.email_high_priority}
                  onCheckedChange={(checked) => updatePreference("email_high_priority", checked)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-900">Medium Priority</p>
                  <p className="text-xs text-muted-foreground">Task assignments, project updates, payments sent</p>
                </div>
                <Switch
                  checked={preferences.email_medium_priority}
                  onCheckedChange={(checked) => updatePreference("email_medium_priority", checked)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-900">Low Priority</p>
                  <p className="text-xs text-muted-foreground">System announcements, general updates</p>
                </div>
                <Switch
                  checked={preferences.email_low_priority}
                  onCheckedChange={(checked) => updatePreference("email_low_priority", checked)}
                />
              </div>

              <Separator />

              <div className="space-y-3">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Email Digest Frequency</p>
                <RadioGroup
                  value={preferences.email_digest_frequency}
                  onValueChange={(value) => updatePreference("email_digest_frequency", value)}
                  className="space-y-2"
                >
                  {[
                    { value: "immediate", label: "Immediate (send emails right away)" },
                    { value: "daily", label: "Daily digest (once per day)" },
                    { value: "weekly", label: "Weekly digest (once per week)" },
                    { value: "never", label: "Never (no email notifications)" },
                  ].map(({ value, label }) => (
                    <div key={value} className="flex items-center space-x-2">
                      <RadioGroupItem value={value} id={value} />
                      <Label htmlFor={value} className="font-normal cursor-pointer text-sm text-gray-900">
                        {label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
            </div>
          </div>
        );
      })()} */}

      {/* Save Footer */}
      <div className="px-6 py-3 flex items-center justify-between">
        <div>
          {hasUnsavedChanges && (
            <p className="text-xs text-amber-600 font-medium">You have unsaved changes</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowDiscardDialog(true)}
              disabled={saving}
            >
              Discard
            </Button>
          )}
          <Button
            type="button"
            variant="dark"
            size="sm"
            onClick={savePreferences}
            disabled={saving || !hasUnsavedChanges}
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </div>
      </div>

      <Dialog open={showDiscardDialog} onOpenChange={(open) => {
        if (!open) {
          setShowDiscardDialog(false);
          setPendingNavigation(null);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard Changes</DialogTitle>
            <DialogDescription>
              Are you sure you want to discard your unsaved changes?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowDiscardDialog(false);
                setPendingNavigation(null);
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                handleDiscard();
                setShowDiscardDialog(false);
                if (pendingNavigation) {
                  const nav = pendingNavigation;
                  setPendingNavigation(null);
                  router.push(nav);
                }
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
