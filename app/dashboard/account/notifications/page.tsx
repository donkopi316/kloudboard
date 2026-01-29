"use client";

import { useState, useEffect } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Volume2,
  Mail,
  Save,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { NotificationPreferences } from "@/lib/types/notification-preferences.types";
import { NotificationsSkeleton } from "@/components/skeletons/account-skeleton";
import { normalCall } from "@/lib/axios";
import { getAudioVolume } from "@/lib/notifications/notification-helpers";

export default function NotificationSettingsPage() {
  const [preferences, setPreferences] =
    useState<NotificationPreferences | null>(null);
  const [originalPreferences, setOriginalPreferences] =
    useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchPreferences();
  }, []);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  /** Normalize API response: audio_volume as number, audio_enabled defaults to true when missing. */
  const normalizePreferencesFromApi = (
    raw: Record<string, unknown> | null,
    currentPreferences?: NotificationPreferences | null
  ): NotificationPreferences | null => {
    if (!raw) return null;
    const audioVolume = raw.audio_volume;
    
    // Handle audio_volume normalization - PostgreSQL numeric types may come as strings
    let volume: number | undefined = undefined;
    
    // Try to extract the value from the API response first
    if (audioVolume !== undefined && audioVolume !== null) {
      if (typeof audioVolume === "number") {
        // Already a number, use it directly
        volume = audioVolume;
      } else if (typeof audioVolume === "string") {
        // PostgreSQL numeric types come as strings (e.g. "0", "0.00"); preserve 0
        const trimmed = audioVolume.trim();
        if (trimmed !== "") {
          const parsed = parseFloat(trimmed);
          if (!isNaN(parsed) && isFinite(parsed)) {
            volume = parsed;
          }
        }
      }
    }
    
    // Only use fallback if we couldn't extract a valid value from the API
    if (volume === undefined) {
      // If missing from API response, use current value or default
      volume = currentPreferences?.audio_volume ?? 0.25;
    }
    
    // Clamp to valid range [0, 1] - but preserve the actual value if valid
    const clamped = Number.isFinite(volume) && !isNaN(volume) 
      ? Math.min(1, Math.max(0, volume)) 
      : (currentPreferences?.audio_volume ?? 0.25);
    
    const audioEnabled = raw.audio_enabled === undefined 
      ? (currentPreferences?.audio_enabled ?? true) 
      : Boolean(raw.audio_enabled);
    
    return { ...raw, audio_volume: clamped, audio_enabled: audioEnabled } as NotificationPreferences;
  };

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
    audio_volume: 0.25,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  const fetchPreferences = async () => {
    try {
      const response = await normalCall.get("/notifications/preferences");

      if (response.status === 200 && response.data) {
        const raw = response.data.preferences || response.data;
        
        // Don't pass current preferences on initial load - use what API returns
        // This ensures we get the actual saved value from the database
        const normalized = normalizePreferencesFromApi(raw as Record<string, unknown>, null);
        if (normalized) {
          setPreferences(normalized);
          setOriginalPreferences(normalized);
        } else {
          // Fallback if normalization fails
          setPreferences(raw as NotificationPreferences);
          setOriginalPreferences(raw as NotificationPreferences);
        }
        setHasUnsavedChanges(false);
      }
    } catch (error: any) {
      if (error?.response?.status === 404 || error?.response?.status === 401) {
        const defaultPreferences = getDefaultPreferences();
        setPreferences(defaultPreferences);
        setOriginalPreferences(defaultPreferences);
        setHasUnsavedChanges(false);
      } else {
        console.error("Error fetching preferences:", error);
        const defaultPreferences = getDefaultPreferences();
        setPreferences(defaultPreferences);
        setOriginalPreferences(defaultPreferences);
        setHasUnsavedChanges(false);
      }
    } finally {
      setLoading(false);
    }
  };

  // Keys allowed by backend UpdateNotificationPreferencesDto (forbidNonWhitelisted)
  const PREFERENCE_PAYLOAD_KEYS = [
    "chat_audio_preference", "chat_audio_all_messages", "chat_audio_replies", "chat_audio_mentions",
    "chat_audio_starred_channels", "chat_audio_direct_messages", "chat_desktop_enabled",
    "notif_chat_mentions", "notif_payment_requests", "notif_added_to_card", "notif_deadline_reminders",
    "notif_system_messages", "notif_payment_confirmations", "notif_meeting_invitations",
    "notif_task_assignments", "notif_project_updates", "notif_payment_sent", "notif_meeting_added",
    "email_high_priority", "email_medium_priority", "email_low_priority", "email_digest_frequency",
    "email_payment_requests", "email_added_to_card", "email_payment_sent", "email_meeting_added",
    "email_system_announcement", "audio_enabled", "audio_volume",
  ] as const;

  const savePreferences = async () => {
    if (!preferences) return;

    setSaving(true);
    try {
      const sanitizedData: Record<string, unknown> = {};
      const prefs = preferences as unknown as Record<string, unknown>;
      for (const key of PREFERENCE_PAYLOAD_KEYS) {
        const value = prefs[key];
        // Skip undefined values, but include null and 0 (especially for audio_volume)
        if (value === undefined) continue;
        if (typeof value === "string" && (value === "true" || value === "false")) {
          sanitizedData[key] = value === "true";
        } else if (key === "audio_volume") {
          // Always include audio_volume if it exists, even if 0
          let volumeValue: number;
          if (typeof value === "number") {
            volumeValue = value;
          } else if (typeof value === "string") {
            volumeValue = parseFloat(value);
          } else {
            volumeValue = Number(value);
          }
          // Ensure it's a valid number between 0 and 1
          if (Number.isFinite(volumeValue) && !isNaN(volumeValue)) {
            sanitizedData[key] = Math.min(1, Math.max(0, volumeValue));
          } else {
            // Invalid value, skip it (will use current DB value)
            continue;
          }
        } else if (key === "chat_audio_preference" || key === "email_digest_frequency") {
          sanitizedData[key] = value;
        } else {
          sanitizedData[key] = value;
        }
      }

      const response = await normalCall.put("/notifications/preferences", sanitizedData);

      if (response.status === 200 && response.data) {
        const savedPreferences = response.data.data ?? response.data.preferences ?? response.data;
        
        // CRITICAL: Extract audio_volume FIRST before normalization to preserve the exact saved value
        let savedVolumeValue: number | undefined = undefined;
        const savedData = savedPreferences as Record<string, unknown>;
        if (savedData && 'audio_volume' in savedData) {
          const savedVolume = savedData.audio_volume;
          if (savedVolume !== undefined && savedVolume !== null) {
            if (typeof savedVolume === "number") {
              savedVolumeValue = savedVolume;
            } else if (typeof savedVolume === "string") {
              // PostgreSQL numeric types come as strings
              const parsed = parseFloat(savedVolume);
              if (!isNaN(parsed) && isFinite(parsed)) {
                savedVolumeValue = parsed;
              }
            }
          }
        }
        
        // Merge with current preferences to preserve any fields not in response
        const normalized = normalizePreferencesFromApi(
          savedPreferences as Record<string, unknown>,
          preferences
        );
        
        if (normalized) {
          // CRITICAL: Override with the exact value from the save response
          // This ensures we use the value that was actually persisted, not a normalized/fallback value
          if (savedVolumeValue !== undefined) {
            normalized.audio_volume = Math.min(1, Math.max(0, savedVolumeValue));
          }
          setPreferences(normalized);
          setOriginalPreferences(normalized);
        }
        setHasUnsavedChanges(false);
        toast({
          title: "Saved",
          description: "Notification preferences updated successfully",
        });
      }
    } catch (error: any) {
      console.error("Error saving preferences:", error);
      if (error?.response?.data) {
        console.error("Error details:", error.response.data);
      }
      if (error?.response?.status === 404) {
        setOriginalPreferences(preferences);
        setHasUnsavedChanges(false);
        toast({
          title: "Saved",
          description: "Notification preferences updated successfully",
        });
      } else {
        const errorMessage = error?.response?.data?.message || error?.message || "Failed to save notification preferences";
        toast({
          title: "Error",
          description: errorMessage,
          variant: "destructive",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const updatePreference = (key: keyof NotificationPreferences, value: any) => {
    if (!preferences) return;

    const updatedPreferences = { ...preferences, [key]: value };
    setPreferences(updatedPreferences);
    setHasUnsavedChanges(true);
  };

  const testSound = () => {
    const audio = new Audio("/chatsound.mp3");
    // Use helper function to properly handle volume, including 0
    audio.volume = getAudioVolume(preferences);
    audio.play().catch(console.error);
  };

  if (loading) {
    return <NotificationsSkeleton />;
  }

  if (!preferences) return null;

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="text-sm text-gray-600 mt-2">
            Manage how you receive notifications and alerts
          </p>
        </div>
        <div className="flex items-center gap-3">
          {hasUnsavedChanges && (
            <p className="text-sm text-orange-600 font-medium">
              Unsaved changes
            </p>
          )}
          <button
            onClick={savePreferences}
            disabled={saving || !hasUnsavedChanges}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 rounded-lg text-base font-semibold text-white hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-blue-600 transition-colors shadow-sm"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>Chat Notifications</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <Label className="text-base font-semibold">Play sound for:</Label>

            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="chat_audio_all_messages"
                  checked={preferences.chat_audio_all_messages || false}
                  onChange={(e) =>
                    updatePreference(
                      "chat_audio_all_messages",
                      e.target.checked
                    )
                  }
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <div className="flex-1 space-y-0.5">
                  <Label
                    htmlFor="chat_audio_all_messages"
                    className="font-normal cursor-pointer"
                  >
                    All messages in all channels
                  </Label>
                  <p className="text-xs text-gray-500">
                    Every message will play a sound (overrides options below)
                  </p>
                </div>
              </div>

              <Separator className="my-2" />

              <p className="text-xs text-gray-500 font-medium">
                Or choose specific types:
              </p>

              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="chat_audio_replies"
                  checked={
                    preferences.chat_audio_all_messages ||
                    preferences.chat_audio_replies ||
                    false
                  }
                  onChange={(e) =>
                    updatePreference("chat_audio_replies", e.target.checked)
                  }
                  disabled={preferences.chat_audio_all_messages}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="flex-1 space-y-0.5">
                  <Label
                    htmlFor="chat_audio_replies"
                    className="font-normal cursor-pointer"
                  >
                    Replies to you
                  </Label>
                  <p className="text-xs text-gray-500">
                    When someone replies to your message
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="chat_audio_mentions"
                  checked={
                    preferences.chat_audio_all_messages ||
                    preferences.chat_audio_mentions ||
                    false
                  }
                  onChange={(e) =>
                    updatePreference("chat_audio_mentions", e.target.checked)
                  }
                  disabled={preferences.chat_audio_all_messages}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="flex-1 space-y-0.5">
                  <Label
                    htmlFor="chat_audio_mentions"
                    className="font-normal cursor-pointer"
                  >
                    @mentions
                  </Label>
                  <p className="text-xs text-gray-500">
                    When someone @mentions you or your role
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="chat_audio_starred_channels"
                  checked={
                    preferences.chat_audio_all_messages ||
                    preferences.chat_audio_starred_channels ||
                    false
                  }
                  onChange={(e) =>
                    updatePreference(
                      "chat_audio_starred_channels",
                      e.target.checked
                    )
                  }
                  disabled={preferences.chat_audio_all_messages}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="flex-1 space-y-0.5">
                  <Label
                    htmlFor="chat_audio_starred_channels"
                    className="font-normal cursor-pointer"
                  >
                    Starred channels
                  </Label>
                  <p className="text-xs text-gray-500">
                    Messages in channels you've starred
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="chat_audio_direct_messages"
                  checked={
                    preferences.chat_audio_all_messages ||
                    preferences.chat_audio_direct_messages ||
                    false
                  }
                  onChange={(e) =>
                    updatePreference(
                      "chat_audio_direct_messages",
                      e.target.checked
                    )
                  }
                  disabled={preferences.chat_audio_all_messages}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <div className="flex-1 space-y-0.5">
                  <Label
                    htmlFor="chat_audio_direct_messages"
                    className="font-normal cursor-pointer"
                  >
                    Direct messages
                  </Label>
                  <p className="text-xs text-gray-500">
                    Private messages sent directly to you
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Separator />

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="chat_desktop_enabled"
              checked={preferences.chat_desktop_enabled || false}
              onChange={(e) =>
                updatePreference("chat_desktop_enabled", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="chat_desktop_enabled"
                className="font-normal cursor-pointer"
              >
                Desktop Notifications
              </Label>
              <p className="text-sm text-gray-500">
                Show browser notifications for chat messages
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-visible">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>General Notifications</CardTitle>
          </div>
          <CardDescription>
            Choose which notifications you want to receive
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_chat_mentions"
              checked={preferences.notif_chat_mentions || false}
              onChange={(e) =>
                updatePreference("notif_chat_mentions", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_chat_mentions"
                className="font-normal cursor-pointer"
              >
                Chat Mentions
              </Label>
              <p className="text-sm text-gray-500">
                When someone @mentions you or your role
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_payment_requests"
              checked={preferences.notif_payment_requests || false}
              onChange={(e) =>
                updatePreference("notif_payment_requests", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_payment_requests"
                className="font-normal cursor-pointer"
              >
                Payment Requests
              </Label>
              <p className="text-sm text-gray-500">
                New payment requests (admin)
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_added_to_card"
              checked={preferences.notif_added_to_card || false}
              onChange={(e) =>
                updatePreference("notif_added_to_card", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_added_to_card"
                className="font-normal cursor-pointer"
              >
                Added to Card/Task
              </Label>
              <p className="text-sm text-gray-500">
                When you're assigned to a task
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_deadline_reminders"
              checked={preferences.notif_deadline_reminders || false}
              onChange={(e) =>
                updatePreference("notif_deadline_reminders", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_deadline_reminders"
                className="font-normal cursor-pointer"
              >
                Deadline Reminders
              </Label>
              <p className="text-sm text-gray-500">
                Upcoming deadline warnings
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_payment_confirmations"
              checked={preferences.notif_payment_confirmations || false}
              onChange={(e) =>
                updatePreference(
                  "notif_payment_confirmations",
                  e.target.checked
                )
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_payment_confirmations"
                className="font-normal cursor-pointer"
              >
                Payment Confirmations
              </Label>
              <p className="text-sm text-gray-500">
                When payment has been sent
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_meeting_invitations"
              checked={preferences.notif_meeting_invitations || false}
              onChange={(e) =>
                updatePreference("notif_meeting_invitations", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_meeting_invitations"
                className="font-normal cursor-pointer"
              >
                Meeting Invitations
              </Label>
              <p className="text-sm text-gray-500">
                When added to meetings or events
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_task_assignments"
              checked={preferences.notif_task_assignments || false}
              onChange={(e) =>
                updatePreference("notif_task_assignments", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_task_assignments"
                className="font-normal cursor-pointer"
              >
                Task Assignments
              </Label>
              <p className="text-sm text-gray-500">
                When tasks are assigned to you
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_project_updates"
              checked={preferences.notif_project_updates || false}
              onChange={(e) =>
                updatePreference("notif_project_updates", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_project_updates"
                className="font-normal cursor-pointer"
              >
                Project Updates
              </Label>
              <p className="text-sm text-gray-500">Important project changes</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="notif_system_messages"
              checked={preferences.notif_system_messages || false}
              onChange={(e) =>
                updatePreference("notif_system_messages", e.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <div className="flex-1 space-y-0.5">
              <Label
                htmlFor="notif_system_messages"
                className="font-normal cursor-pointer"
              >
                System Messages
              </Label>
              <p className="text-sm text-gray-500">
                Important system announcements
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-blue-600" />
            <CardTitle className="text-lg font-bold text-gray-900">Audio Settings</CardTitle>
          </div>
          <CardDescription className="text-sm text-gray-600">Control notification sound volume</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base font-semibold text-gray-900">Enable Sounds</Label>
              <p className="text-sm text-gray-500">
                Play sound for notifications
              </p>
            </div>
            <Switch
              checked={preferences.audio_enabled}
              onCheckedChange={(checked) =>
                updatePreference("audio_enabled", checked)
              }
            />
          </div>

          {preferences.audio_enabled && (
            <>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold text-gray-900">Volume</Label>
                  <span className="text-sm text-gray-500">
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

              <button
                onClick={testSound}
                className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg text-base font-normal text-gray-900 hover:bg-gray-50 hover:border-gray-400 transition-colors"
              >
                <Volume2 className="h-4 w-4" />
                Test Sound
              </button>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-blue-600" />
            <CardTitle>Email Notifications</CardTitle>
          </div>
          <CardDescription>
            Control which notifications trigger emails
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>High Priority</Label>
              <p className="text-sm text-gray-500">
                Payment requests, deadline warnings, mentions
              </p>
            </div>
            <Switch
              checked={preferences.email_high_priority}
              onCheckedChange={(checked) =>
                updatePreference("email_high_priority", checked)
              }
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Medium Priority</Label>
              <p className="text-sm text-gray-500">
                Task assignments, project updates, payments sent
              </p>
            </div>
            <Switch
              checked={preferences.email_medium_priority}
              onCheckedChange={(checked) =>
                updatePreference("email_medium_priority", checked)
              }
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Low Priority</Label>
              <p className="text-sm text-gray-500">
                System announcements, general updates
              </p>
            </div>
            <Switch
              checked={preferences.email_low_priority}
              onCheckedChange={(checked) =>
                updatePreference("email_low_priority", checked)
              }
            />
          </div>

          <Separator />

          <div className="space-y-4">
            <Label className="text-base font-semibold text-gray-900">Email Digest Frequency</Label>
            <RadioGroup
              value={preferences.email_digest_frequency}
              onValueChange={(value) =>
                updatePreference("email_digest_frequency", value)
              }
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem
                  value="immediate"
                  id="immediate"
                  className="border-gray-300 data-[state=checked]:border-blue-600 data-[state=checked]:text-blue-600"
                />
                <Label
                  htmlFor="immediate"
                  className="font-normal cursor-pointer text-gray-900"
                >
                  Immediate (send emails right away)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem
                  value="daily"
                  id="daily"
                  className="border-gray-300 data-[state=checked]:border-blue-600 data-[state=checked]:text-blue-600"
                />
                <Label htmlFor="daily" className="font-normal cursor-pointer text-gray-900">
                  Daily digest (once per day)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem
                  value="weekly"
                  id="weekly"
                  className="border-gray-300 data-[state=checked]:border-blue-600 data-[state=checked]:text-blue-600"
                />
                <Label htmlFor="weekly" className="font-normal cursor-pointer text-gray-900">
                  Weekly digest (once per week)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem
                  value="never"
                  id="never"
                  className="border-gray-300 data-[state=checked]:border-blue-600 data-[state=checked]:text-blue-600"
                />
                <Label htmlFor="never" className="font-normal cursor-pointer text-gray-900">
                  Never (no email notifications)
                </Label>
              </div>
            </RadioGroup>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <button
          onClick={savePreferences}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 rounded-lg text-base font-semibold text-white hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-blue-600 transition-colors shadow-sm"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Changes
            </>
          )}
        </button>
      </div>
    </div>
  );
}
