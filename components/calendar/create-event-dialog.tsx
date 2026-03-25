"use client";

import { useState, useEffect, useRef, useCallback } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Calendar as CalendarIcon, Users, CheckCircle2, AlertCircle } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

import { CalendarEvent } from "./calendar-context";

interface CreateEventDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    selectedDate?: Date;
    selectedEndDate?: Date;
    onSuccess: () => void;
    eventToEdit?: CalendarEvent;
    projectId?: string;
}

// Generate time options in 15-minute increments
const generateTimeOptions = () => {
    const options = [];
    for (let hour = 0; hour < 24; hour++) {
        for (let minute = 0; minute < 60; minute += 15) {
            const h = hour % 12 || 12;
            const ampm = hour < 12 ? 'AM' : 'PM';
            const label = `${h}:${minute.toString().padStart(2, '0')} ${ampm}`;
            const value = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
            options.push({ label, value });
        }
    }
    return options;
};

const TIME_OPTIONS = generateTimeOptions();

export function CreateEventDialog({
    open,
    onOpenChange,
    selectedDate,
    selectedEndDate,
    onSuccess,
    eventToEdit,
    projectId,
}: CreateEventDialogProps) {
    const [eventType, setEventType] = useState<"meeting" | "event">("event");

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [startDate, setStartDate] = useState<Date | undefined>(undefined);
    const [endDate, setEndDate] = useState<Date | undefined>(undefined);
    const [startTime, setStartTime] = useState("09:00");
    const [endTime, setEndTime] = useState("10:00");

    const [attendees, setAttendees] = useState<Array<{ email: string; name: string; type: "internal" | "external" }>>([]);
    const [attendeeType, setAttendeeType] = useState<"internal" | "external">("internal");
    const [selectedInternalUser, setSelectedInternalUser] = useState("");
    const [externalEmail, setExternalEmail] = useState("");
    const [projectMembers, setProjectMembers] = useState<Array<{ id: string; email: string; full_name: string }>>([]);

    const [allDay, setAllDay] = useState(false);

    type RepeatFrequency = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
    type RepeatEndType = "NEVER" | "ON_DATE" | "AFTER_OCCURRENCES";

    const [repeatFrequency, setRepeatFrequency] = useState<RepeatFrequency>("NONE");
    const [repeatInterval, setRepeatInterval] = useState(1);
    const [repeatEndType, setRepeatEndType] = useState<RepeatEndType>("NEVER");
    const [repeatEndDate, setRepeatEndDate] = useState<Date | undefined>(undefined);
    const [repeatOccurrenceCount, setRepeatOccurrenceCount] = useState(10);
    const [repeatWeekdays, setRepeatWeekdays] = useState<number[]>([]);
    const [repeatMonthDay, setRepeatMonthDay] = useState<number>(1);

    const [submitting, setSubmitting] = useState(false);
    const [isGoogleConnected, setIsGoogleConnected] = useState(false);
    const [checkingGoogleConnection, setCheckingGoogleConnection] = useState(true);
    const [googleRedirectUri, setGoogleRedirectUri] = useState<string | null>(null);
    const [googleAuthUrl, setGoogleAuthUrl] = useState<string | null>(null);
    const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
    const [disconnectDialogOpen, setDisconnectDialogOpen] = useState(false);
    const { toast } = useToast();
    const supabase = createClient();

    // Snapshot of form values when dialog opens, used for dirty checking
    const initialValuesRef = useRef({
        eventType: "event" as "meeting" | "event",
        title: "",
        description: "",
        startTime: "09:00",
        endTime: "10:00",
        allDay: false,
        repeatFrequency: "NONE" as RepeatFrequency,
        repeatInterval: 1,
        repeatEndType: "NEVER" as RepeatEndType,
        repeatEndDate: undefined as Date | undefined,
        repeatOccurrenceCount: 10,
        repeatWeekdays: [] as number[],
        repeatMonthDay: 1,
    });

    const isDirty = useCallback(() => {
        const init = initialValuesRef.current;
        return (
            title !== init.title ||
            description !== init.description ||
            eventType !== init.eventType ||
            startTime !== init.startTime ||
            endTime !== init.endTime ||
            allDay !== init.allDay ||
            repeatFrequency !== init.repeatFrequency ||
            repeatInterval !== init.repeatInterval ||
            repeatEndType !== init.repeatEndType ||
            repeatOccurrenceCount !== init.repeatOccurrenceCount ||
            (repeatWeekdays.slice().sort().join(",") !== init.repeatWeekdays.slice().sort().join(",")) ||
            repeatMonthDay !== init.repeatMonthDay ||
            (repeatEndDate ? repeatEndDate.toISOString().slice(0, 10) : "") !==
              (init.repeatEndDate ? init.repeatEndDate.toISOString().slice(0, 10) : "")
        );
    }, [
        title,
        description,
        eventType,
        startTime,
        endTime,
        allDay,
        repeatFrequency,
        repeatInterval,
        repeatEndType,
        repeatEndDate,
        repeatOccurrenceCount,
        repeatWeekdays,
        repeatMonthDay,
    ]);

    const handleClose = useCallback(() => {
        if (isDirty()) {
            setDiscardDialogOpen(true);
        } else {
            onOpenChange(false);
        }
    }, [isDirty, onOpenChange]);

    const handleConfirmDiscard = useCallback(() => {
        setDiscardDialogOpen(false);
        onOpenChange(false);
    }, [onOpenChange]);

    const notifyInbox = async (type: "event_created" | "meeting_created", notifTitle: string, message: string, projId?: string) => {
        const link = projId ? `/calendar?project=${projId}` : undefined;
        const payload = { type, title: notifTitle, message, link };
        try {
            const res = await apiFetch("/api/notifications/self", {
                method: "POST",
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
        } catch (err) {
            console.log("[notifyInbox] Error:", err);
        }
    };

    const getAuthHeaders = async () => {
        try {
            const { data: { session } = {} as any } = await supabase.auth.getSession();
            const token = session?.access_token;
            const headers: Record<string, string> = { "Content-Type": "application/json" };
            if (token) {
                let clean = String(token).trim().replace(/^\"|\"$/g, '');
                clean = clean.replace(/\r|\n|\s+/g, '');
                headers["Authorization"] = `Bearer ${clean}`;
            }
            return headers;
        } catch {
            return { "Content-Type": "application/json" };
        }
    };

    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

    useEffect(() => {
        if (open && eventType === "meeting") {
            checkGoogleConnection();
        }
    }, [open, eventType]);

    // Fetch Google auth URL when not connected so we can show redirect_uri hint and use same URL for Connect Now
    useEffect(() => {
        if (!open || eventType !== "meeting" || isGoogleConnected || checkingGoogleConnection) return;
        let cancelled = false;
        (async () => {
            try {
                const response = await apiFetch('/api/social/google/auth');
                if (cancelled) return;
                const data = await response.json();
                if (data?.authUrl) setGoogleAuthUrl(data.authUrl);
                if (data?.redirectUri) setGoogleRedirectUri(data.redirectUri);
            } catch {
                if (!cancelled) {
                    setGoogleAuthUrl(null);
                    setGoogleRedirectUri(null);
                }
            }
        })();
        return () => { cancelled = true; };
    }, [open, eventType, isGoogleConnected, checkingGoogleConnection]);

    useEffect(() => {
        if (open && eventType === "meeting" && projectId) {
            fetchProjectMembers();
        }
    }, [open, eventType, projectId]);

    const checkGoogleConnection = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
                const { data } = await supabase
                    .from('users')
                    .select('google_refresh_token')
                    .eq('id', user.id)
                    .single();

                setIsGoogleConnected(!!data?.google_refresh_token);
            }
        } catch (error) {
            console.error('Error checking Google connection:', error);
        } finally {
            setCheckingGoogleConnection(false);
        }
    };

    const handleConnectGoogle = async () => {
        try {
            const url = googleAuthUrl;
            if (url) {
                if (googleRedirectUri) {
                    try {
                        await navigator.clipboard.writeText(googleRedirectUri);
                        toast({
                            title: "Redirect URI copied",
                            description: "If you see redirect_uri_mismatch, paste it into Google Console → Credentials → OAuth client → Authorized redirect URIs.",
                        });
                    } catch {
                        // ignore clipboard
                    }
                }
                window.location.href = url;
                return;
            }
            const response = await apiFetch('/api/social/google/auth');
            const data = await response.json().catch(() => ({}));
            const { authUrl, redirectUri, error: apiError, message: apiMessage } = data;
            if (!response.ok) {
                toast({
                    title: "Error",
                    description: apiMessage || apiError || "Failed to connect Google Calendar",
                    variant: "destructive",
                });
                return;
            }
            if (redirectUri) {
                try {
                    await navigator.clipboard.writeText(redirectUri);
                    toast({
                        title: "Redirect URI copied",
                        description: "If you see redirect_uri_mismatch, paste it into Google Console → Credentials → OAuth client → Authorized redirect URIs.",
                    });
                } catch {
                    // ignore
                }
            }
            if (authUrl) window.location.href = authUrl;
            else {
                toast({
                    title: "Error",
                    description: "No auth URL returned. Check backend GOOGLE_CLIENT_ID.",
                    variant: "destructive",
                });
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to connect Google Calendar",
                variant: "destructive",
            });
        }
    };

    const handleDisconnectGoogle = async () => {
        try {
            const response = await apiFetch("/api/social/google/disconnect", { method: "POST" });
            if (response.ok) {
                setIsGoogleConnected(false);
                toast({
                    title: "Disconnected",
                    description: "Google Calendar has been disconnected",
                });
            } else {
                const data = await response.json().catch(() => ({}));
                toast({
                    title: "Error",
                    description: (data as { error?: string })?.error || "Failed to disconnect Google Calendar",
                    variant: "destructive",
                });
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to disconnect Google Calendar",
                variant: "destructive",
            });
        }
    };

    const fetchProjectMembers = async () => {
        if (!projectId) return;

        try {
            const response = await apiFetch(`/api/projects/${projectId}/team`);
            if (response.ok) {
                const data = await response.json();
                const rawMembers = data?.data?.members ?? data?.members ?? [];
                const list = Array.isArray(rawMembers)
                    ? rawMembers.map((m: { id?: string; user_id?: string; email?: string | null; full_name?: string | null; fullName?: string | null }) => ({
                        id: m.id ?? m.user_id ?? '',
                        email: (m.email ?? '').trim(),
                        full_name: (m.full_name ?? m.fullName ?? '').trim(),
                    })).filter((m) => m.id)
                    : [];
                setProjectMembers(list);
            }
        } catch (error) {
            console.error("Error fetching project members:", error);
        }
    };

    useEffect(() => {
        if (open) {
            if (eventToEdit) {
                const editEventType = eventToEdit.type === "meeting" ? "meeting" : "event";
                const editTitle = eventToEdit.title;
                const editDescription = eventToEdit.description || "";
                let editStartTime = "09:00";
                let editEndTime = "10:00";
                let editAllDay = false;

                setEventType(editEventType);
                setTitle(editTitle);
                setDescription(editDescription);

                const eventDate = parseISO(eventToEdit.event_date || eventToEdit.start_time || new Date().toISOString());
                setStartDate(eventDate);
                setEndDate(eventDate);

                if (eventToEdit.all_day) {
                    editAllDay = true;
                    setAllDay(true);
                    setStartTime("09:00");
                    setEndTime("10:00");
                } else {
                    setAllDay(false);
                    editStartTime = format(eventDate, "HH:mm");
                    setStartTime(editStartTime);
                    if (eventToEdit.end_time) {
                        const endDateObj = parseISO(eventToEdit.end_time);
                        editEndTime = format(endDateObj, "HH:mm");
                        setEndTime(editEndTime);
                        setEndDate(endDateObj);
                    } else {
                        const endDateObj = new Date(eventDate);
                        endDateObj.setHours(endDateObj.getHours() + 1);
                        editEndTime = format(endDateObj, "HH:mm");
                        setEndTime(editEndTime);
                    }
                }

                const rawRule = (eventToEdit as any).recurrence_rule;
                const isRecurring = Boolean((eventToEdit as any).is_recurring) || Boolean(rawRule);
                let editRepeatFrequency: RepeatFrequency = "NONE";
                let editRepeatInterval = 1;
                let editRepeatEndType: RepeatEndType = "NEVER";
                let editRepeatEndDate: Date | undefined = undefined;
                let editRepeatOccurrenceCount = 10;
                let editRepeatWeekdays: number[] = [eventDate.getUTCDay()];
                let editRepeatMonthDay = eventDate.getUTCDate();

                if (isRecurring && rawRule) {
                    const frequency = String(rawRule.frequency ?? "NONE").toUpperCase();
                    if (frequency === "DAILY" || frequency === "WEEKLY" || frequency === "MONTHLY" || frequency === "YEARLY") {
                        editRepeatFrequency = frequency as RepeatFrequency;
                    }
                    const intervalVal = Number(rawRule.interval ?? 1);
                    if (Number.isFinite(intervalVal) && intervalVal >= 1) editRepeatInterval = intervalVal;

                    if (Array.isArray(rawRule.byWeekday) && rawRule.byWeekday.length > 0) {
                        const list: number[] = (rawRule.byWeekday as any[])
                            .map((n: any) => Number(n))
                            .filter((n: number) => Number.isFinite(n) && n >= 0 && n <= 6);
                        editRepeatWeekdays = Array.from(new Set(list)).sort((a, b) => a - b);
                    }

                    if (Array.isArray(rawRule.byMonthDay) && rawRule.byMonthDay.length > 0) {
                        const val = Number(rawRule.byMonthDay[0]);
                        if (Number.isFinite(val) && val >= 1 && val <= 31) editRepeatMonthDay = Math.trunc(val);
                    }

                    const endTypeVal = String(rawRule.endType ?? "NEVER").toUpperCase();
                    if (endTypeVal === "NEVER" || endTypeVal === "ON_DATE" || endTypeVal === "AFTER_OCCURRENCES") {
                        editRepeatEndType = endTypeVal as RepeatEndType;
                    }

                    if (editRepeatEndType === "ON_DATE" && rawRule.endDate) {
                        const endDateStr = String(rawRule.endDate);
                        if (/^\d{4}-\d{2}-\d{2}$/.test(endDateStr)) {
                            const [y, m, d] = endDateStr.split("-").map(Number);
                            const parsedLocal = new Date(y, m - 1, d);
                            if (!Number.isNaN(parsedLocal.getTime())) editRepeatEndDate = parsedLocal;
                        } else {
                            const parsed = parseISO(endDateStr);
                            if (!Number.isNaN(parsed.getTime())) editRepeatEndDate = parsed;
                        }
                    }

                    if (editRepeatEndType === "AFTER_OCCURRENCES") {
                        const cnt = Number(rawRule.occurrenceCount ?? 10);
                        if (Number.isFinite(cnt) && cnt >= 1) editRepeatOccurrenceCount = cnt;
                    }
                }

                setRepeatFrequency(editRepeatFrequency);
                setRepeatInterval(editRepeatInterval);
                setRepeatEndType(editRepeatEndType);
                setRepeatEndDate(editRepeatEndDate);
                setRepeatOccurrenceCount(editRepeatOccurrenceCount);
                setRepeatWeekdays(editRepeatWeekdays);
                setRepeatMonthDay(editRepeatMonthDay);

                initialValuesRef.current = {
                    eventType: editEventType,
                    title: editTitle,
                    description: editDescription,
                    startTime: editStartTime,
                    endTime: editEndTime,
                    allDay: editAllDay,
                    repeatFrequency: editRepeatFrequency,
                    repeatInterval: editRepeatInterval,
                    repeatEndType: editRepeatEndType,
                    repeatEndDate: editRepeatEndDate,
                    repeatOccurrenceCount: editRepeatOccurrenceCount,
                    repeatWeekdays: editRepeatWeekdays,
                    repeatMonthDay: editRepeatMonthDay,
                };
            } else {
                resetForm();

                let initStartTime = "09:00";
                let initEndTime = "10:00";

                if (selectedDate) {
                    setStartDate(selectedDate);
                    setEndDate(selectedDate);

                    const isStartOfDay = selectedDate.getHours() === 0 && selectedDate.getMinutes() === 0;

                    if (!isStartOfDay) {
                        initStartTime = format(selectedDate, "HH:mm");
                        setStartTime(initStartTime);
                        if (selectedEndDate) {
                            initEndTime = format(selectedEndDate, "HH:mm");
                            setEndTime(initEndTime);
                            setEndDate(selectedEndDate);
                        } else {
                            const endDateObj = new Date(selectedDate);
                            endDateObj.setHours(endDateObj.getHours() + 1);
                            initEndTime = format(endDateObj, "HH:mm");
                            setEndTime(initEndTime);
                        }
                    } else {
                        setStartTime("09:00");
                        setEndTime("10:00");
                    }
                } else {
                    const now = new Date();
                    setStartDate(now);
                    setEndDate(now);
                    setStartTime("09:00");
                    setEndTime("10:00");
                }

                initialValuesRef.current = {
                    eventType: "event",
                    title: "",
                    description: "",
                    startTime: initStartTime,
                    endTime: initEndTime,
                    allDay: false,
                    repeatFrequency: "NONE" as RepeatFrequency,
                    repeatInterval: 1,
                    repeatEndType: "NEVER" as RepeatEndType,
                    repeatEndDate: undefined as Date | undefined,
                    repeatOccurrenceCount: 10,
                    repeatWeekdays: [] as number[],
                    repeatMonthDay: 1,
                };
            }
        }
    }, [open, selectedDate, selectedEndDate, eventToEdit]);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const handleAddAttendee = () => {
        if (attendeeType === "internal") {
            if (!selectedInternalUser) return;

            const member = projectMembers.find(m => m.id === selectedInternalUser);
            if (!member) return;
            if (!member.email?.trim() || !emailRegex.test(member.email.trim())) {
                toast({
                    title: "Cannot add attendee",
                    description: "This team member does not have a valid email address.",
                    variant: "destructive",
                });
                return;
            }

            setAttendees((prev) => {
                if (prev.find(a => a.email === member.email)) {
                    toast({
                        title: "Already added",
                        description: "This person is already in the attendees list",
                        variant: "destructive",
                    });
                    return prev;
                }
                return [...prev, {
                    email: member.email,
                    name: member.full_name ?? member.email,
                    type: "internal" as const
                }];
            });
            setSelectedInternalUser("");
        } else {
            if (!externalEmail.trim()) return;

            if (!emailRegex.test(externalEmail.trim())) {
                toast({
                    title: "Invalid email",
                    description: "Please enter a valid email address",
                    variant: "destructive",
                });
                return;
            }

            const trimmed = externalEmail.trim();
            setAttendees((prev) => {
                if (prev.find(a => a.email === trimmed)) {
                    toast({
                        title: "Already added",
                        description: "This email is already in the attendees list",
                        variant: "destructive",
                    });
                    return prev;
                }
                return [...prev, {
                    email: trimmed,
                    name: trimmed,
                    type: "external" as const
                }];
            });
            setExternalEmail("");
        }
    };

    const toLocalDateInputValue = (d: Date | undefined): string => {
        if (!d) return "";
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const dd = String(d.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
    };

    const uniq = (nums: number[]) => Array.from(new Set(nums));

    const buildRecurrencePayload = (): {
        enabled: boolean;
        frequency?: RepeatFrequency;
        interval?: number;
        byWeekday?: number[];
        byMonthDay?: number[];
        endType?: RepeatEndType;
        endDate?: string;
        occurrenceCount?: number;
    } => {
        if (repeatFrequency === "NONE") {
            return { enabled: false };
        }

        const enabled = true;
        const rule: any = {
            enabled,
            frequency: repeatFrequency,
            interval: Math.max(1, Math.floor(repeatInterval)),
            endType: repeatEndType,
        };

        if (repeatFrequency === "WEEKLY") {
            const fallbackWeekday = startDate ? startDate.getUTCDay() : 0;
            const weekdays = repeatWeekdays.length ? repeatWeekdays : [fallbackWeekday];
            rule.byWeekday = weekdays;
        }

        if (repeatFrequency === "MONTHLY") {
            const fallbackDay = startDate ? startDate.getUTCDate() : 1;
            const day = repeatMonthDay ?? fallbackDay;
            rule.byMonthDay = [Math.max(1, Math.min(31, Math.trunc(day)))];
        }

        if (repeatEndType === "ON_DATE") {
            if (repeatEndDate) {
                // Store as date-only (YYYY-MM-DD) to avoid timezone shifts.
                rule.endDate = toLocalDateInputValue(repeatEndDate);
            }
        } else if (repeatEndType === "AFTER_OCCURRENCES") {
            rule.occurrenceCount = Math.max(1, Math.min(100, Math.floor(repeatOccurrenceCount)));
        }

        return rule;
    };

    const handleCreateEvent = async () => {
        if (!title.trim() || !startDate || !endDate) {
            toast({
                title: "Missing information",
                description: "Please fill in the title and dates",
                variant: "destructive",
            });
            return;
        }

        if (repeatFrequency !== "NONE") {
            if (repeatEndType === "ON_DATE" && !repeatEndDate) {
                toast({
                    title: "Missing recurrence end date",
                    description: "Select an end date for the recurring series (or switch to Never).",
                    variant: "destructive",
                });
                return;
            }

            if (repeatEndDate && startDate) {
                const startDay = new Date(startDate);
                startDay.setHours(0, 0, 0, 0);
                const endDay = new Date(repeatEndDate);
                endDay.setHours(0, 0, 0, 0);
                if (endDay < startDay) {
                toast({
                    title: "Invalid recurrence end date",
                    description: "The recurrence end date must be on or after the start date.",
                    variant: "destructive",
                });
                return;
                }
            }

            if (repeatEndType === "AFTER_OCCURRENCES" && (!repeatOccurrenceCount || repeatOccurrenceCount < 1)) {
                toast({
                    title: "Invalid recurrence count",
                    description: "Occurrence count must be at least 1.",
                    variant: "destructive",
                });
                return;
            }

            if (repeatEndType === "AFTER_OCCURRENCES" && repeatOccurrenceCount > 100) {
                toast({
                    title: "Recurrence too long",
                    description: "For performance, the maximum number of occurrences is 100.",
                    variant: "destructive",
                });
                setRepeatOccurrenceCount(100);
                return;
            }
        }

        if (eventType === "meeting" && !projectId) {
            toast({
                title: "Project required",
                description: "Open a project from the sidebar to schedule meetings.",
                variant: "destructive",
            });
            return;
        }

        if (eventType === "meeting" && !(eventToEdit?.type === "meeting" && eventToEdit?.id) && attendees.length === 0) {
            toast({
                title: "Missing attendees",
                description: "Please add at least one attendee to the meeting",
                variant: "destructive",
            });
            return;
        }

        if (eventType === "meeting") {
            if (eventToEdit?.type === "meeting" && eventToEdit?.id) {
                await handleUpdateMeeting();
            } else {
                await handleCreateMeeting();
            }
        } else {
            await handleCreateReminder();
        }
    };

    const handleCreateMeeting = async () => {
        if (!startDate || !endDate) return;
        setSubmitting(true);
        try {
            const parseDateTime = (date: Date, time: string) => {
                const [hours, minutes] = time.split(':').map(Number);
                const dateTime = new Date(date);
                dateTime.setHours(hours, minutes, 0, 0);
                return dateTime;
            };

            const startDateTime = parseDateTime(startDate, startTime);
            const endDateTime = parseDateTime(endDate, endTime);
            const scheduledFor = startDateTime.toISOString();
            const endTimeIso = endDateTime.toISOString();

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            const validAttendees = attendees.filter((a) => a.email?.trim() && emailRegex.test(a.email.trim()));
            if (validAttendees.length === 0) {
                toast({
                    title: "Invalid attendees",
                    description: "Please add at least one attendee with a valid email address.",
                    variant: "destructive",
                });
                setSubmitting(false);
                return;
            }

            const url = `/api/meetings${projectId ? `?projectId=${projectId}` : ''}`;
            const response = await apiFetch(url, {
                method: "POST",
                body: JSON.stringify({
                    title,
                    description: description || undefined,
                    scheduledFor,
                    endTime: endTimeIso,
                    attendees: validAttendees.map((a) => ({ email: a.email.trim(), name: a.name || a.email })),
                    recurrence: buildRecurrencePayload(),
                }),
            });

            if (response.ok) {
                const result = await response.json().catch(() => ({}));
                const addedToGoogle = result.googleEventCreated === true;
                toast({
                    title: "Meeting created!",
                    description: addedToGoogle
                        ? "Meeting added to calendar"
                        : "Meeting saved. Connect Google Calendar in settings to sync with calendar.google.com.",
                });
                notifyInbox("meeting_created", "Meeting scheduled", `"${title}" has been added to your calendar.`, projectId);
                resetForm();
                onSuccess();
                onOpenChange(false);
            } else {
                const error = await response.json().catch(() => ({}));
                const message = Array.isArray(error?.message)
                    ? error.message.join(". ")
                    : (error?.message || error?.error || "Please try again.");
                toast({
                    title: "Failed to create meeting",
                    description: message,
                    variant: "destructive",
                });
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to create meeting. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleUpdateMeeting = async () => {
        if (!eventToEdit?.id || !startDate || !endDate) return;
        setSubmitting(true);
        try {
            const parseDateTime = (date: Date, time: string) => {
                const [hours, minutes] = time.split(':').map(Number);
                const dateTime = new Date(date);
                dateTime.setHours(hours, minutes, 0, 0);
                return dateTime.toISOString();
            };
            const startIso = parseDateTime(startDate, startTime);
            const endIso = parseDateTime(endDate, endTime);
            const headers = await getAuthHeaders();
            const response = await apiFetch(`/api/meetings/${eventToEdit.id}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({
                    title: title.trim(),
                    description: description?.trim() || undefined,
                    scheduledFor: startIso,
                    endTime: endIso,
                    googleMeetUrl: undefined,
                    recurrence: buildRecurrencePayload(),
                }),
            });
            if (response.ok) {
                toast({
                    title: "Meeting updated!",
                    description: "Your meeting has been updated.",
                });
                resetForm();
                onSuccess();
                onOpenChange(false);
            } else {
                const error = await response.json().catch(() => ({}));
                toast({
                    title: "Failed to update meeting",
                    description: (error as any)?.message || "Please try again",
                    variant: "destructive",
                });
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to update meeting. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateReminder = async () => {
        if (!startDate || !endDate) return;
        setSubmitting(true);
        try {
            const [startHour, startMin] = startTime.split(':').map(Number);
            const [endHour, endMin] = endTime.split(':').map(Number);

            const eventDateTime = new Date(startDate);
            if (allDay) {
                eventDateTime.setHours(0, 0, 0);
            } else {
                eventDateTime.setHours(startHour, startMin, 0);
            }

            const eventEndDateTime = new Date(endDate);
            if (allDay) {
                eventEndDateTime.setHours(23, 59, 59);
            } else {
                eventEndDateTime.setHours(endHour, endMin, 0);
            }

            const method = eventToEdit ? "PUT" : "POST";
            const body = {
                title,
                description,
                startTime: eventDateTime.toISOString(),
                endTime: eventEndDateTime.toISOString(),
                type: 'event',
                allDay: allDay,
                recurrence: buildRecurrencePayload(),
            };

            const path = eventToEdit
                ? `/api/events/${eventToEdit.id}`
                : `/api/events${projectId ? `?projectId=${projectId}` : ""}`;
            const response = await apiFetch(path, {
                method,
                body: JSON.stringify(body),
            });

            if (response.ok) {
                toast({
                    title: eventToEdit ? "Event updated!" : "Event created!",
                    description: "Your calendar has been updated",
                });
                if (!eventToEdit) {
                    notifyInbox("event_created", "Event created", `"${title}" has been added to your calendar.`, projectId);
                }
                resetForm();

                setTimeout(() => {
                    onSuccess();
                    onOpenChange(false);
                }, 100);
            } else {
                const error = await response.json().catch(() => ({}));
                toast({
                    title: eventToEdit ? "Failed to update event" : "Failed to create event",
                    description: error?.error || "Please try again",
                    variant: "destructive",
                });
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: "Failed to save event. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const resetForm = () => {
        setEventType("event");
        setTitle("");
        setDescription("");
        setStartDate(undefined);
        setEndDate(undefined);
        setStartTime("09:00");
        setEndTime("10:00");
        setAttendees([]);
        setAttendeeType("internal");
        setSelectedInternalUser("");
        setExternalEmail("");
        setAllDay(false);
        setRepeatFrequency("NONE");
        setRepeatInterval(1);
        setRepeatEndType("NEVER");
        setRepeatEndDate(undefined);
        setRepeatOccurrenceCount(10);
        setRepeatWeekdays([]);
        setRepeatMonthDay(1);
    };

    // Format date for display
    const formatDateDisplay = (dateStr: string) => {
        if (!dateStr) return "";
        try {
            const date = new Date(dateStr);
            return format(date, "MMMM do, yyyy");
        } catch {
            return dateStr;
        }
    };

    const dialogTitle = eventToEdit
        ? (eventToEdit.type === "meeting" ? "Edit Meeting" : "Edit Event")
        : (eventType === "meeting" ? "Schedule Meeting" : "Create Event");

    const dialogSubtitle = eventToEdit
        ? "Update the details below"
        : (eventType === "meeting" ? "Set up a meeting with your team" : "Add a new event to your calendar");

    return (
        <>
            <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); else onOpenChange(v); }}>
                <DialogContent className="p-0 gap-0 sm:max-w-md max-h-[85vh] flex flex-col overflow-hidden bg-white border-[#E4E7EB] shadow-2xl rounded-2xl" aria-describedby="create-event-description">
                    <DialogDescription id="create-event-description" className="sr-only">
                        {dialogTitle}
                    </DialogDescription>
                    <DialogTitle className="sr-only">{dialogTitle}</DialogTitle>

                    {/* Header */}
                    <div className="flex items-center gap-4 px-5 py-4 border-b border-[#E4E7EB] shrink-0">
                        <div className="h-9 w-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                            {eventType === "meeting" ? (
                                <Users className="h-4 w-4 text-gray-500" />
                            ) : (
                                <CalendarIcon className="h-4 w-4 text-gray-500" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h2 className="text-lg font-semibold text-gray-900">{dialogTitle}</h2>
                            <p className="text-sm text-gray-500">{dialogSubtitle}</p>
                        </div>
                    </div>

                    {/* Form Content */}
                    <form
                        className="flex flex-col min-h-0 flex-1 overflow-hidden"
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleCreateEvent();
                        }}
                    >
                    <div className="overflow-y-auto min-h-0 flex-1">
                        <div className="px-5 py-4 space-y-4">
                            {/* Event Type Selector - only show if not editing */}
                            {!eventToEdit && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Type</Label>
                                    <Select value={eventType} onValueChange={(value: any) => setEventType(value)}>
                                        <SelectTrigger className="h-9">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="event">
                                                <div className="flex items-center gap-2">
                                                    <CalendarIcon className="h-3.5 w-3.5" />
                                                    <span>Event</span>
                                                </div>
                                            </SelectItem>
                                            <SelectItem value="meeting">
                                                <div className="flex items-center gap-2">
                                                    <Users className="h-3.5 w-3.5" />
                                                    <span>Meeting</span>
                                                </div>
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}

                            {/* Title */}
                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Title</Label>
                                <Input
                                    placeholder={eventType === "meeting" ? "Meeting title" : "Event title"}
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    className="h-9"
                                    autoFocus
                                />
                            </div>

                            {/* Description */}
                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Description</Label>
                                <Textarea
                                    placeholder="Add description..."
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    rows={2}
                                    className="resize-none text-sm"
                                />
                            </div>

                            {/* Date and Time */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Start Date</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                className={cn(
                                                    "w-full h-9 justify-start text-left font-normal text-sm",
                                                    !startDate && "text-muted-foreground"
                                                )}
                                            >
                                                <CalendarIcon className="mr-2 h-3.5 w-3.5 text-gray-400" />
                                                {startDate ? format(startDate, "MMM d, yyyy") : "Select"}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <CalendarComponent
                                                mode="single"
                                                selected={startDate}
                                                onSelect={(date) => {
                                                    setStartDate(date);
                                                    if (!endDate || (date && date > endDate)) {
                                                        setEndDate(date);
                                                    }
                                                }}
                                                initialFocus
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Start Time</Label>
                                    <Select
                                        value={startTime}
                                        onValueChange={setStartTime}
                                        disabled={allDay}
                                    >
                                        <SelectTrigger className="h-9">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="max-h-60 w-[130px]">
                                            {TIME_OPTIONS.map((opt) => (
                                                <SelectItem key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">End Date</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                className={cn(
                                                    "w-full h-9 justify-start text-left font-normal text-sm",
                                                    !endDate && "text-muted-foreground"
                                                )}
                                            >
                                                <CalendarIcon className="mr-2 h-3.5 w-3.5 text-gray-400" />
                                                {endDate ? format(endDate, "MMM d, yyyy") : "Select"}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <CalendarComponent
                                                mode="single"
                                                selected={endDate}
                                                onSelect={setEndDate}
                                                disabled={(date) => startDate ? date < startDate : false}
                                                initialFocus
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">End Time</Label>
                                    <Select
                                        value={endTime}
                                        onValueChange={setEndTime}
                                        disabled={allDay}
                                    >
                                        <SelectTrigger className="h-9">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="max-h-60 w-[130px]">
                                            {TIME_OPTIONS.map((opt) => (
                                                <SelectItem key={opt.value} value={opt.value}>
                                                    {opt.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Recurrence */}
                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Repeat</Label>
                                <Select
                                    value={repeatFrequency}
                                    onValueChange={(v: any) => {
                                        const next = v as RepeatFrequency;
                                        setRepeatFrequency(next);
                                        if (next === "WEEKLY" && startDate && repeatWeekdays.length === 0) {
                                            setRepeatWeekdays([startDate.getUTCDay()]);
                                        }
                                        if (next === "MONTHLY" && startDate) {
                                            setRepeatMonthDay(startDate.getUTCDate());
                                        }
                                    }}
                                >
                                    <SelectTrigger className="h-9">
                                        <SelectValue placeholder="Repeat" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="NONE">Does not repeat</SelectItem>
                                        <SelectItem value="DAILY">Daily</SelectItem>
                                        <SelectItem value="WEEKLY">Weekly</SelectItem>
                                        <SelectItem value="MONTHLY">Monthly</SelectItem>
                                        <SelectItem value="YEARLY">Yearly</SelectItem>
                                    </SelectContent>
                                </Select>

                                {repeatFrequency !== "NONE" && (
                                    <div className="space-y-3 pt-1.5">
                                        <p className="text-[11px] text-gray-500">
                                            This will create a repeating series in your Kloudboard calendar.
                                        </p>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1.5">
                                                <Label className="text-xs text-muted-foreground">Every</Label>
                                                <div className="flex items-center gap-2">
                                                    <Input
                                                        type="number"
                                                        min={1}
                                                        step={1}
                                                        value={repeatInterval}
                                                        onChange={(e) => {
                                                            const val = parseInt(e.target.value || "1", 10);
                                                            setRepeatInterval(Number.isFinite(val) ? Math.max(1, val) : 1);
                                                        }}
                                                        className="h-9"
                                                    />
                                                    <span className="text-xs text-gray-500">
                                                        {repeatFrequency === "DAILY"
                                                            ? "day(s)"
                                                            : repeatFrequency === "WEEKLY"
                                                              ? "week(s)"
                                                              : repeatFrequency === "MONTHLY"
                                                                ? "month(s)"
                                                                : "year(s)"}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label className="text-xs text-muted-foreground">End</Label>
                                                <Select value={repeatEndType} onValueChange={(v: any) => setRepeatEndType(v as any)}>
                                                    <SelectTrigger className="h-9">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="NEVER">Never</SelectItem>
                                                        <SelectItem value="ON_DATE">On date</SelectItem>
                                                        <SelectItem value="AFTER_OCCURRENCES">After occurrences</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>

                                        {repeatEndType === "ON_DATE" && (
                                            <div className="space-y-1.5">
                                                <Label className="text-xs text-muted-foreground">End Date</Label>
                                                <Input
                                                    type="date"
                                                    value={toLocalDateInputValue(repeatEndDate)}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (!val) {
                                                            setRepeatEndDate(undefined);
                                                            return;
                                                        }
                                                        const parsed = new Date(`${val}T00:00:00`);
                                                        if (!Number.isNaN(parsed.getTime())) setRepeatEndDate(parsed);
                                                    }}
                                                    className="h-9"
                                                />
                                            </div>
                                        )}

                                        {repeatEndType === "AFTER_OCCURRENCES" && (
                                            <div className="space-y-1.5">
                                                <Label className="text-xs text-muted-foreground">Occurrences</Label>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    max={100}
                                                    step={1}
                                                    value={repeatOccurrenceCount}
                                                    onChange={(e) => {
                                                        const val = parseInt(e.target.value || "10", 10);
                                                        setRepeatOccurrenceCount(
                                                            Number.isFinite(val)
                                                                ? Math.max(1, Math.min(100, val))
                                                                : 10,
                                                        );
                                                    }}
                                                    className="h-9"
                                                />
                                            </div>
                                        )}

                                        {repeatFrequency === "WEEKLY" && (
                                            <div className="space-y-1.5">
                                                <Label className="text-xs text-muted-foreground">Weekdays</Label>
                                                <div className="grid grid-cols-7 gap-2">
                                                    {[
                                                        { label: "Sun", day: 0 },
                                                        { label: "Mon", day: 1 },
                                                        { label: "Tue", day: 2 },
                                                        { label: "Wed", day: 3 },
                                                        { label: "Thu", day: 4 },
                                                        { label: "Fri", day: 5 },
                                                        { label: "Sat", day: 6 },
                                                    ].map((d) => (
                                                        <label
                                                            key={d.day}
                                                            className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer"
                                                        >
                                                            <Checkbox
                                                                id={`weekday-${d.day}`}
                                                                checked={repeatWeekdays.includes(d.day)}
                                                                onCheckedChange={(checked) => {
                                                                    const isChecked = Boolean(checked);
                                                                    setRepeatWeekdays((prev) => {
                                                                        if (isChecked) {
                                                                            return uniq([...prev, d.day]);
                                                                        }
                                                                        if (prev.length <= 1) return prev;
                                                                        return prev.filter((x) => x !== d.day);
                                                                    });
                                                                }}
                                                            />
                                                            <span className="select-none">{d.label}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {repeatFrequency === "MONTHLY" && (
                                            <div className="space-y-1.5">
                                                <Label className="text-xs text-muted-foreground">Day of month</Label>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    max={31}
                                                    step={1}
                                                    value={repeatMonthDay}
                                                    onChange={(e) => {
                                                        const val = parseInt(e.target.value || "1", 10);
                                                        setRepeatMonthDay(Number.isFinite(val) ? Math.max(1, Math.min(31, val)) : 1);
                                                    }}
                                                    className="h-9"
                                                />
                                            </div>
                                        )}

                                        {eventType === "meeting" && (
                                            <p className="text-[11px] text-gray-500">
                                                Recurring meetings are expanded in Kloudboard. Google invitations are created for the first occurrence only.
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* All Day Checkbox */}
                            {eventType === "event" && (
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        id="all-day"
                                        checked={allDay}
                                        onCheckedChange={(checked) => setAllDay(checked as boolean)}
                                    />
                                    <Label htmlFor="all-day" className="text-sm font-normal cursor-pointer text-gray-600">
                                        All day
                                    </Label>
                                </div>
                            )}

                            {/* Meeting specific: Google connection status */}
                            {eventType === "meeting" && !checkingGoogleConnection && (
                                <div className={cn(
                                    "rounded-lg px-3.5 py-3 flex items-start gap-3",
                                    isGoogleConnected
                                        ? "bg-emerald-50 border border-emerald-100"
                                        : "bg-amber-50 border border-amber-100"
                                )}>
                                    {isGoogleConnected ? (
                                        <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                                    ) : (
                                        <AlertCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[13px] font-medium text-gray-900">
                                            {isGoogleConnected ? "Google Calendar Connected" : "Google Calendar Not Connected"}
                                        </p>
                                        <p className="text-xs text-gray-500 mt-0.5">
                                            {isGoogleConnected
                                                ? "Meeting will sync and generate a Google Meet link. Invitations (with link) are emailed to other attendees; you won’t get an email if you’re the only attendee."
                                                : "Connect to auto-sync and get Google Meet links."}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={isGoogleConnected ? () => setDisconnectDialogOpen(true) : handleConnectGoogle}
                                            className={cn(
                                                "text-xs font-medium mt-1.5",
                                                isGoogleConnected
                                                    ? "text-rose-300 hover:text-rose-400"
                                                    : "text-amber-600 hover:text-amber-700"
                                            )}
                                        >
                                            {isGoogleConnected ? "Disconnect" : "Connect Now"}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Meeting specific: Attendees */}
                            {eventType === "meeting" && (
                                <div className="space-y-2.5">
                                    <Label className="text-xs text-muted-foreground">Attendees</Label>

                                    {!projectId && (
                                        <p className="text-xs text-amber-700 rounded-lg bg-amber-50 border border-amber-100 px-3 py-2">
                                            Select a project from the sidebar to load team members.
                                        </p>
                                    )}

                                    <div className="flex items-center gap-1.5 rounded-lg bg-gray-100 p-1">
                                        <button
                                            type="button"
                                            onClick={() => setAttendeeType("internal")}
                                            disabled={!projectId}
                                            className={cn(
                                                "flex-1 text-[13px] px-3 py-1.5 rounded-md transition-all font-medium",
                                                attendeeType === "internal"
                                                    ? "bg-white text-gray-900 shadow-sm"
                                                    : "text-gray-500 hover:text-gray-700",
                                                !projectId && "opacity-50 cursor-not-allowed"
                                            )}
                                        >
                                            Team Member
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setAttendeeType("external")}
                                            className={cn(
                                                "flex-1 text-[13px] px-3 py-1.5 rounded-md transition-all font-medium",
                                                attendeeType === "external"
                                                    ? "bg-white text-gray-900 shadow-sm"
                                                    : "text-gray-500 hover:text-gray-700"
                                            )}
                                        >
                                            External Email
                                        </button>
                                    </div>

                                    <div className="flex gap-2">
                                        {attendeeType === "internal" ? (
                                            <Select value={selectedInternalUser} onValueChange={setSelectedInternalUser} disabled={!projectId}>
                                                <SelectTrigger className="flex-1 h-9">
                                                    <SelectValue placeholder={projectId ? "Select team member" : "Select a project first"} />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {projectMembers.length === 0 && projectId ? (
                                                        <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                                                            No other team members in this project. Use External Email to add attendees.
                                                        </div>
                                                    ) : (
                                                        projectMembers
                                                            .filter(member => !attendees.find(a => a.email === member.email))
                                                            .map((member) => (
                                                                <SelectItem key={member.id} value={member.id}>
                                                                    <span>{member.full_name || "Team member"}</span>
                                                                    {member.email && <span className="text-muted-foreground ml-1.5">({member.email})</span>}
                                                                </SelectItem>
                                                            ))
                                                    )}
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <Input
                                                type="email"
                                                placeholder="Enter email address"
                                                value={externalEmail}
                                                onChange={(e) => setExternalEmail(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        handleAddAttendee();
                                                    }
                                                }}
                                                className="flex-1 h-9"
                                            />
                                        )}
                                        <Button
                                            type="button"
                                            onClick={handleAddAttendee}
                                            variant="dark"
                                            size="sm"
                                            disabled={attendeeType === "internal" ? !selectedInternalUser : !externalEmail.trim()}
                                            className="h-9 px-3"
                                        >
                                            Add
                                        </Button>
                                    </div>

                                    {attendees.length > 0 && (
                                        <div className="space-y-1.5 pt-1">
                                            <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Added ({attendees.length})</p>
                                            {attendees.map((attendee, index) => (
                                                <div key={`${attendee.email}-${index}`} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-2 rounded-lg group">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className={cn(
                                                            "h-7 w-7 rounded-full flex items-center justify-center shrink-0 text-[11px] font-semibold",
                                                            attendee.type === "internal"
                                                                ? "bg-blue-100 text-blue-600"
                                                                : "bg-gray-200 text-gray-500"
                                                        )}>
                                                            {(attendee.name || attendee.email).charAt(0).toUpperCase()}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="truncate text-[13px] font-medium text-gray-900">{attendee.name}</span>
                                                                {attendee.type === "internal" ? (
                                                                    <span className="shrink-0 text-[10px] font-medium text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded">Team</span>
                                                                ) : (
                                                                    <span className="shrink-0 text-[10px] font-medium text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">External</span>
                                                                )}
                                                            </div>
                                                            {attendee.email !== attendee.name && (
                                                                <span className="truncate block text-[11px] text-gray-400">{attendee.email}</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setAttendees((prev) => prev.filter((_, i) => i !== index))}
                                                        className="h-6 w-6 flex items-center justify-center shrink-0 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors opacity-0 group-hover:opacity-100"
                                                    >
                                                        <span className="text-base leading-none">&times;</span>
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-5 py-3 border-t border-[#E4E7EB] bg-gray-50 flex items-center shrink-0">
                        <div className="flex items-center gap-4 text-xs text-gray-500">
                            <span className="flex items-center gap-1.5">
                                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">Tab</kbd>
                                <span>Navigate</span>
                            </span>
                            <span className="flex items-center gap-1.5">
                                <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E4E7EB] font-mono text-[10px]">&crarr;</kbd>
                                <span>Submit</span>
                            </span>
                        </div>
                        <div className="ml-auto flex items-center gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleClose}
                                disabled={submitting}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="dark"
                                size="sm"
                                disabled={submitting || !title.trim()}
                            >
                                {submitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                                {eventToEdit ? "Update" : "Save"}
                            </Button>
                        </div>
                    </div>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Discard changes?</AlertDialogTitle>
                        <AlertDialogDescription>
                            You have unsaved changes. Are you sure you want to discard them?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Keep editing</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDiscard}
                            className="bg-red-600 text-white hover:bg-red-700"
                        >
                            Discard
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={disconnectDialogOpen} onOpenChange={setDisconnectDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Disconnect Google Calendar?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Meetings will no longer sync and Google Meet links won't be generated automatically.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => { setDisconnectDialogOpen(false); handleDisconnectGoogle(); }}
                            className="bg-red-600 text-white hover:bg-red-700"
                        >
                            Disconnect
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
