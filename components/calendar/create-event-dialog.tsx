"use client";

import { useState, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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

    const [submitting, setSubmitting] = useState(false);
    const [isGoogleConnected, setIsGoogleConnected] = useState(false);
    const [checkingGoogleConnection, setCheckingGoogleConnection] = useState(true);
    const [googleRedirectUri, setGoogleRedirectUri] = useState<string | null>(null);
    const [googleAuthUrl, setGoogleAuthUrl] = useState<string | null>(null);
    const { toast } = useToast();
    const supabase = createClient();

    const notifyInbox = async (type: "event_created" | "meeting_created", notifTitle: string, message: string, projId?: string) => {
        const link = projId ? `/dashboard/calendar?project=${projId}` : undefined;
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
                setEventType(eventToEdit.type === "meeting" ? "meeting" : "event");
                setTitle(eventToEdit.title);
                setDescription(eventToEdit.description || "");

                const eventDate = parseISO(eventToEdit.event_date || eventToEdit.start_time || new Date().toISOString());
                setStartDate(eventDate);
                setEndDate(eventDate);

                if (eventToEdit.all_day) {
                    setAllDay(true);
                    setStartTime("09:00");
                    setEndTime("10:00");
                } else {
                    setAllDay(false);
                    setStartTime(format(eventDate, "HH:mm"));
                    if (eventToEdit.end_time) {
                        const endDateObj = parseISO(eventToEdit.end_time);
                        setEndTime(format(endDateObj, "HH:mm"));
                        setEndDate(endDateObj);
                    } else {
                        const endDateObj = new Date(eventDate);
                        endDateObj.setHours(endDateObj.getHours() + 1);
                        setEndTime(format(endDateObj, "HH:mm"));
                    }
                }
            } else {
                resetForm();
                if (selectedDate) {
                    setStartDate(selectedDate);
                    setEndDate(selectedDate);

                    const isStartOfDay = selectedDate.getHours() === 0 && selectedDate.getMinutes() === 0;

                    if (!isStartOfDay) {
                        setStartTime(format(selectedDate, "HH:mm"));
                        if (selectedEndDate) {
                            setEndTime(format(selectedEndDate, "HH:mm"));
                            setEndDate(selectedEndDate);
                        } else {
                            const endDateObj = new Date(selectedDate);
                            endDateObj.setHours(endDateObj.getHours() + 1);
                            setEndTime(format(endDateObj, "HH:mm"));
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

    const handleCreateEvent = async () => {
        if (!title.trim() || !startDate || !endDate) {
            toast({
                title: "Missing information",
                description: "Please fill in the title and dates",
                variant: "destructive",
            });
            return;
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
                }),
            });

            if (response.ok) {
                toast({
                    title: "Meeting created!",
                    description: "Meeting added to calendar",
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

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col !top-1/2 !-translate-y-1/2" aria-describedby="create-event-description">
                <DialogDescription id="create-event-description" className="sr-only">
                    {eventToEdit ? (eventToEdit.type === "meeting" ? "Edit meeting" : "Edit event") : "Create event"}
                </DialogDescription>
                <DialogHeader className="shrink-0">
                    <DialogTitle className="text-xl font-semibold">
                        {eventToEdit ? (eventToEdit.type === "meeting" ? "Edit Meeting" : "Edit Event") : "Create Event"}
                    </DialogTitle>
                </DialogHeader>

                <div className="overflow-y-auto min-h-0 flex-1 -mx-1 px-1">
                    <div className="space-y-5 py-2">
                        {/* Event Type Selector - only show if not editing */}
                        {!eventToEdit && (
                            <div className="space-y-2">
                                <Label className="text-sm font-medium">Type</Label>
                                <Select value={eventType} onValueChange={(value: any) => setEventType(value)}>
                                    <SelectTrigger className="h-10">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="event">
                                            <div className="flex items-center gap-2">
                                                <CalendarIcon className="h-4 w-4" />
                                                <span>Event</span>
                                            </div>
                                        </SelectItem>
                                        <SelectItem value="meeting">
                                            <div className="flex items-center gap-2">
                                                <Users className="h-4 w-4" />
                                                <span>Meeting</span>
                                            </div>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        {/* Title */}
                        <div className="space-y-2">
                            <Label className="text-sm font-medium">Title</Label>
                            <Input
                                placeholder="Event title"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                className="h-10"
                                autoFocus
                            />
                        </div>

                        {/* Description */}
                        <div className="space-y-2">
                            <Label className="text-sm font-medium">Description</Label>
                            <Textarea
                                placeholder="Add description..."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                rows={3}
                                className="resize-none bg-gray-50 border-gray-200"
                            />
                        </div>

                        {/* Date and Time */}
                        <>
                            {/* Start Date & Time */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium">Start Date</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                className={cn(
                                                    "w-full h-10 justify-start text-left font-normal",
                                                    !startDate && "text-muted-foreground"
                                                )}
                                            >
                                                <CalendarIcon className="mr-2 h-4 w-4" />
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
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium">Start Time</Label>
                                    <Select
                                        value={startTime}
                                        onValueChange={setStartTime}
                                        disabled={allDay}
                                    >
                                        <SelectTrigger className="h-10">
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

                            {/* End Date & Time */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium">End Date</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                className={cn(
                                                    "w-full h-10 justify-start text-left font-normal",
                                                    !endDate && "text-muted-foreground"
                                                )}
                                            >
                                                <CalendarIcon className="mr-2 h-4 w-4" />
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
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium">End Time</Label>
                                    <Select
                                        value={endTime}
                                        onValueChange={setEndTime}
                                        disabled={allDay}
                                    >
                                        <SelectTrigger className="h-10">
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

                            {/* All Day Checkbox */}
                            {eventType === "event" && (
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        id="all-day"
                                        checked={allDay}
                                        onCheckedChange={(checked) => setAllDay(checked as boolean)}
                                    />
                                    <Label htmlFor="all-day" className="text-sm font-normal cursor-pointer">
                                        All day
                                    </Label>
                                </div>
                            )}
                        </>

                        {/* Meeting specific: Google connection status */}
                        {eventType === "meeting" && !checkingGoogleConnection && (
                            <div className="rounded-lg p-3 bg-muted/30">
                                <div className="flex items-start gap-3">
                                    {isGoogleConnected ? (
                                        <>
                                            <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                                            <div className="flex-1">
                                                <p className="text-sm font-medium">Google Calendar Connected</p>
                                                <p className="text-xs text-muted-foreground mt-0.5">
                                                    Meeting will sync and generate a Google Meet link.
                                                </p>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={handleDisconnectGoogle}
                                                    className="h-7 text-xs mt-2"
                                                >
                                                    Disconnect
                                                </Button>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                                            <div className="flex-1 space-y-2">
                                                <p className="text-sm font-medium">Google Calendar Not Connected</p>
                                                <p className="text-xs text-muted-foreground">
                                                    Connect to auto-sync and get Google Meet links.
                                                </p>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={handleConnectGoogle}
                                                    className="h-7 text-xs"
                                                >
                                                    Connect Now
                                                </Button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Meeting specific: Attendees */}
                        {eventType === "meeting" && (
                            <div className="space-y-3">
                                <Label className="text-sm font-medium">Attendees</Label>

                                {!projectId && (
                                    <p className="text-xs text-muted-foreground rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2">
                                        Select a project from the sidebar to load team members and add them here.
                                    </p>
                                )}

                                <div className="rounded-lg p-3 space-y-3 bg-muted/30">
                                    <RadioGroup value={attendeeType} onValueChange={(value: string) => setAttendeeType(value as "internal" | "external")}>
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="internal" id="internal" disabled={!projectId} />
                                            <Label htmlFor="internal" className={cn("font-normal cursor-pointer text-sm", !projectId && "text-muted-foreground")}>Team Member</Label>
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <RadioGroupItem value="external" id="external" />
                                            <Label htmlFor="external" className="font-normal cursor-pointer text-sm">External Email</Label>
                                        </div>
                                    </RadioGroup>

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
                                                                    {member.full_name || member.email || "Team member"}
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
                                            size="sm"
                                            variant="outline"
                                            disabled={attendeeType === "internal" ? !selectedInternalUser : !externalEmail.trim()}
                                            className="h-9"
                                        >
                                            Add
                                        </Button>
                                    </div>

                                    {attendees.length > 0 ? (
                                        <div className="space-y-1.5 pt-1 border-t border-border/50">
                                            <p className="text-xs font-medium text-muted-foreground">Added ({attendees.length})</p>
                                            {attendees.map((attendee, index) => (
                                                <div key={`${attendee.email}-${index}`} className="flex items-center justify-between text-sm bg-background px-3 py-2 rounded-lg border">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        {attendee.type === "internal" ? (
                                                            <span className="px-1.5 py-0.5 text-xs bg-primary/10 text-primary rounded shrink-0">Team</span>
                                                        ) : (
                                                            <span className="px-1.5 py-0.5 text-xs bg-muted text-muted-foreground rounded shrink-0">External</span>
                                                        )}
                                                        <span className="truncate">{attendee.name}</span>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => setAttendees((prev) => prev.filter((_, i) => i !== index))}
                                                        className="h-6 w-6 p-0 shrink-0"
                                                    >
                                                        ×
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-muted-foreground">No attendees added yet. Select above and click Add.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 pt-4 shrink-0">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={submitting}
                        className="h-10 px-4 border-[#E4E7EB]"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleCreateEvent}
                        disabled={submitting || !title.trim()}
                        className="h-10 px-4 bg-gray-900 text-white hover:bg-gray-800"
                    >
                        {submitting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            "Save"
                        )}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
