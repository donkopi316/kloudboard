"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Calendar, Clock, Video, Users, CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { format, parseISO, parse, isValid } from "date-fns";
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

export function CreateEventDialog({
    open,
    onOpenChange,
    selectedDate,
    selectedEndDate,
    onSuccess,
    eventToEdit,
    projectId,
}: CreateEventDialogProps) {
    const [eventType, setEventType] = useState<"video" | "meeting" | "event">("event");

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [date, setDate] = useState("");
    const [time, setTime] = useState("");
    const [endTime, setEndTime] = useState("");

    const [meetLink, setMeetLink] = useState("");
    const [attendees, setAttendees] = useState<Array<{ email: string; name: string; type: "internal" | "external" }>>([]);
    const [attendeeType, setAttendeeType] = useState<"internal" | "external">("internal");
    const [selectedInternalUser, setSelectedInternalUser] = useState("");
    const [externalEmail, setExternalEmail] = useState("");
    const [projectMembers, setProjectMembers] = useState<Array<{ id: string; email: string; full_name: string }>>([]);

    const [allDay, setAllDay] = useState(false);
    const [color, setColor] = useState("#3b82f6");

    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [isGoogleConnected, setIsGoogleConnected] = useState(false);
    const [checkingGoogleConnection, setCheckingGoogleConnection] = useState(true);
    const { toast } = useToast();
    const supabase = createClient();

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

    const predefinedColors = [
        "#ef4444",
        "#f97316",
        "#f59e0b",
        "#22c55e",
        "#10b981",
        "#06b6d4",
        "#3b82f6",
        "#6366f1",
        "#8b5cf6",
        "#d946ef",
    ];

    useEffect(() => {
        if (open && eventType === "meeting") {
            checkGoogleConnection();
        }
    }, [open, eventType]);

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
            const response = await fetch('/api/google/auth');
            const { authUrl } = await response.json();
            window.location.href = authUrl;
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to connect Google Calendar",
                variant: "destructive",
            });
        }
    };

    const fetchProjectMembers = async () => {
        if (!projectId) return;

        try {
            const response = await fetch(`/api/projects/${projectId}/team`);
            if (response.ok) {
                const { members } = await response.json();
                setProjectMembers(members || []);
            }
        } catch (error) {
            console.error("Error fetching project members:", error);
        }
    };


    useEffect(() => {
        if (open) {
            if (eventToEdit) {
                setTitle(eventToEdit.title);
                setDescription(eventToEdit.description || "");

                const eventDate = parseISO(eventToEdit.event_date || eventToEdit.start_time || new Date().toISOString());
                setDate(format(eventDate, "yyyy-MM-dd"));

                if (eventToEdit.all_day) {
                    setAllDay(true);
                    setTime("");
                    setEndTime("");
                } else {
                    setAllDay(false);
                    setTime(format(eventDate, "HH:mm"));
                    if (eventToEdit.end_time) {
                        const endDate = parseISO(eventToEdit.end_time);
                        setEndTime(format(endDate, "HH:mm"));
                    } else {
                        const endDate = new Date(eventDate);
                        endDate.setHours(endDate.getHours() + 1);
                        setEndTime(format(endDate, "HH:mm"));
                    }
                }

                setColor(eventToEdit.color || "#3b82f6");
            } else {
                resetForm();
                if (selectedDate) {
                    setDate(format(selectedDate, "yyyy-MM-dd"));

                    const isStartOfDay = selectedDate.getHours() === 0 && selectedDate.getMinutes() === 0;

                    if (!isStartOfDay) {
                        setTime(format(selectedDate, "HH:mm"));
                        if (selectedEndDate) {
                            setEndTime(format(selectedEndDate, "HH:mm"));
                        } else {
                            const endDate = new Date(selectedDate);
                            endDate.setHours(endDate.getHours() + 1);
                            setEndTime(format(endDate, "HH:mm"));
                        }
                    } else {
                        const now = new Date();
                        const nextHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
                        setTime(format(nextHour, "HH:mm"));
                        if (selectedEndDate) {
                            setEndTime(format(selectedEndDate, "HH:mm"));
                        } else {
                            const endHour = new Date(nextHour);
                            endHour.setHours(endHour.getHours() + 1);
                            setEndTime(format(endHour, "HH:mm"));
                        }
                    }
                } else {
                    const now = new Date();
                    setDate(format(now, "yyyy-MM-dd"));
                    const nextHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0);
                    setTime(format(nextHour, "HH:mm"));
                }
            }
        }
    }, [open, selectedDate, selectedEndDate, eventToEdit]);

    const handleAddAttendee = () => {
        if (attendeeType === "internal") {
            if (!selectedInternalUser) return;

            const member = projectMembers.find(m => m.id === selectedInternalUser);
            if (!member) return;

            if (attendees.find(a => a.email === member.email)) {
                toast({
                    title: "Already added",
                    description: "This person is already in the attendees list",
                    variant: "destructive",
                });
                return;
            }

            setAttendees([...attendees, {
                email: member.email,
                name: member.full_name,
                type: "internal"
            }]);
            setSelectedInternalUser("");
        } else {
            if (!externalEmail.trim()) return;

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(externalEmail.trim())) {
                toast({
                    title: "Invalid email",
                    description: "Please enter a valid email address",
                    variant: "destructive",
                });
                return;
            }

            if (attendees.find(a => a.email === externalEmail.trim())) {
                toast({
                    title: "Already added",
                    description: "This email is already in the attendees list",
                    variant: "destructive",
                });
                return;
            }

            setAttendees([...attendees, {
                email: externalEmail.trim(),
                name: externalEmail.trim(),
                type: "external"
            }]);
            setExternalEmail("");
        }
    };

    const handleCreateEvent = async () => {
        if (!title.trim() || !date) {
            toast({
                title: "Missing information",
                description: "Please fill in the title and date",
                variant: "destructive",
            });
            return;
        }


        if (eventType === "meeting" && (!time || !endTime)) {
            toast({
                title: "Missing time",
                description: "Please set start and end times for the meeting",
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

        if (eventType === "event" && !allDay && !time) {
            toast({
                title: "Missing time",
                description: "Please set a time or mark as all-day event",
                variant: "destructive",
            });
            return;
        }

        if (eventType === "video") {
            await handleCreateVideo();
        } else if (eventType === "meeting") {
            await handleCreateMeeting();
        } else {
            await handleCreateReminder();
        }
    };

    const handleCreateVideo = async () => {
        setSubmitting(true);
        try {
            const parseDateTime = (d: string, t?: string) => {
                if (!t) return new Date(`${d}T23:59:59`);
                const ampm = /[AP]M$/i.test(t.trim());
                const dt = ampm
                    ? parse(`${d} ${t}`, "yyyy-MM-dd hh:mm a", new Date())
                    : parse(`${d} ${t}`, "yyyy-MM-dd HH:mm", new Date());
                return isValid(dt) ? dt : new Date(`${d}T${t}`);
            };

            const dueDate = parseDateTime(date, time);

            const headers = await getAuthHeaders();
            const response = await fetch(`/api/projects/${projectId}/videos`, {
                method: "POST",
                headers,
                body: JSON.stringify({
                    title,
                    description,
                    due_date: dueDate.toISOString(),
                }),
            });

            if (response.ok) {
                toast({
                    title: "Video created!",
                    description: "Video added to project and calendar",
                });
                resetForm();
                onSuccess();
                onOpenChange(false);
            } else if (response.status === 401 || response.status === 403) {
                toast({
                    title: "Not authorized",
                    description: response.status === 401 ? "Please sign in to create videos." : "You don't have access to this project.",
                    variant: "destructive",
                });
            } else {
                let errorMsg = "Please try again";
                try {
                    const error = await response.json();
                    errorMsg = error?.error || error?.message || errorMsg;
                } catch (e) { }
                toast({
                    title: "Failed to create video",
                    description: errorMsg,
                    variant: "destructive",
                });
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to create video. Please try again.",
                variant: "destructive",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateMeeting = async () => {
        setSubmitting(true);
        try {
            const parseDateTime = (d: string, t?: string) => {
                if (!t) return new Date(`${d}T00:00:00`);
                const ampm = /[AP]M$/i.test(t.trim());
                const dt = ampm
                    ? parse(`${d} ${t}`, "yyyy-MM-dd hh:mm a", new Date())
                    : parse(`${d} ${t}`, "yyyy-MM-dd HH:mm", new Date());
                return isValid(dt) ? dt : new Date(`${d}T${t}`);
            };

            const startDateTime = parseDateTime(date, time);
            if (!isValid(startDateTime)) {
                toast({
                    title: "Invalid date or time",
                    description: "Please check the meeting date and start time.",
                    variant: "destructive",
                });
                setSubmitting(false);
                return;
            }

            const meetingBase = (apiBase || "").replace(/\/api\/?$/, "");
            const url = projectId
                ? `${meetingBase}/api/meetings?projectId=${projectId}`
                : `${meetingBase}/api/meetings`;
            const body: { title: string; description?: string; scheduledFor: string } = {
                title: String(title).trim(),
                scheduledFor: startDateTime.toISOString(),
            };
            if (description && String(description).trim()) {
                body.description = String(description).trim();
            }

            const headers = await getAuthHeaders();
            const response = await fetch(url, {
                method: "POST",
                headers,
                body: JSON.stringify(body),
            });

            if (response.ok) {
                toast({
                    title: "Meeting created!",
                    description: "Meeting added to calendar",
                });
                resetForm();
                onSuccess();
                onOpenChange(false);
            } else if (response.status === 401 || response.status === 403) {
                toast({
                    title: "Not authorized",
                    description: response.status === 401 ? "Please sign in to schedule meetings." : "You don't have access to this project.",
                    variant: "destructive",
                });
            } else {
                let errorMsg = "Please try again";
                try {
                    const error = await response.json();
                    errorMsg = error?.error || error?.message || errorMsg;
                } catch (e) { }
                toast({
                    title: "Failed to create meeting",
                    description: errorMsg,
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

    const handleCreateReminder = async () => {
        setSubmitting(true);
        try {
            const parseDateTimeGeneric = (d: string, t?: string, defaultToStart = true) => {
                if (!t) return defaultToStart ? new Date(`${d}T00:00:00`) : new Date(`${d}T23:59:59`);
                const ampm = /[AP]M$/i.test(t.trim());
                const dt = ampm
                    ? parse(`${d} ${t}`, "yyyy-MM-dd hh:mm a", new Date())
                    : parse(`${d} ${t}`, "yyyy-MM-dd HH:mm", new Date());
                return isValid(dt) ? dt : new Date(`${d}T${t}`);
            };

            const eventDateTime = allDay
                ? new Date(`${date}T00:00:00`)
                : parseDateTimeGeneric(date, time, true);

            const endDateTime = allDay
                ? new Date(`${date}T23:59:59`)
                : (endTime ? parseDateTimeGeneric(date, endTime, false) : new Date(eventDateTime.getTime() + 60 * 60 * 1000));

            const method = eventToEdit ? "PUT" : "POST";
            const url = eventToEdit
                ? `/api/events/${eventToEdit.id}`
                : "/api/events";
            const body = method === 'POST'
                ? {
                    title,
                    description,
                    startTime: eventDateTime.toISOString(),
                    endTime: endDateTime.toISOString(),
                    location: undefined,
                    type: 'event',
                    color: color,
                    allDay: allDay,
                }
                : {
                    title,
                    description,
                    startTime: eventDateTime.toISOString(),
                    endTime: endDateTime.toISOString(),
                    location: undefined,
                    type: 'event',
                    color: color,
                    allDay: allDay,
                };

            const headers = await getAuthHeaders();
            const fetchUrl = apiBase
                ? (method === 'POST' && projectId ? `${apiBase}/api/events?projectId=${projectId}` : `${apiBase}/api/events/${eventToEdit?.id || ''}`)
                : (method === 'POST' && projectId ? `${url}?projectId=${projectId}` : url);

            const response = await fetch(fetchUrl, {
                method,
                headers,
                body: JSON.stringify(body),
            });

            if (response.ok) {
                const responseData = await response.json().catch(() => ({}));

                toast({
                    title: eventToEdit ? "Event updated!" : "Event created!",
                    description: "Your calendar has been updated",
                });
                resetForm();

                setTimeout(() => {
                    onSuccess();
                    onOpenChange(false);
                }, 100);
            } else if (response.status === 401 || response.status === 403) {
                toast({
                    title: "Not authorized",
                    description: response.status === 401 ? "Please sign in to create events." : "You don't have access to this project.",
                    variant: "destructive",
                });
            } else {
                let errorMsg = "Please try again";
                try {
                    const error = await response.json();
                    errorMsg = error?.error || error?.message || errorMsg;
                } catch (e) { }
                toast({
                    title: eventToEdit ? "Failed to update event" : "Failed to create event",
                    description: errorMsg,
                    variant: "destructive",
                });
            }
        } catch (error: any) {
            if (error?.name === 'AbortError' || error?.message?.includes('aborted')) {
                console.warn('[Create Event] Request was aborted, but this may be normal if the component unmounted');
            } else {
                console.error('[Create Event] Error creating event:', error);
                toast({
                    title: "Error",
                    description: error?.message || "Failed to save event. Please try again.",
                    variant: "destructive",
                });
            }
        } finally {
            setSubmitting(false);
        }
    };

    const resetForm = () => {
        setEventType("event");
        setTitle("");
        setDescription("");
        setDate("");
        setTime("");
        setEndTime("");
        setMeetLink("");
        setAttendees([]);
        setAttendeeType("internal");
        setSelectedInternalUser("");
        setExternalEmail("");
        setAllDay(false);
        setColor("#3b82f6");
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-125 max-h-[90vh] overflow-y-auto bg-[hsl(210deg_20%_98.04%)] !rounded-[5px] shadow-none">
                <DialogHeader>
                    <DialogTitle>
                        {eventType === "video" ? "Add New Video to Calendar" : eventType === "meeting" ? "Schedule Meeting" : "Create Event"}
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    {!eventToEdit && (
                        <div className="space-y-2">
                            <Label>Type *</Label>
                            <Select value={eventType} onValueChange={(value: any) => setEventType(value)}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="video">
                                        <div className="flex items-center gap-2">
                                            <Video className="h-4 w-4" />
                                            <span>New Video</span>
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="meeting">
                                        <div className="flex items-center gap-2">
                                            <Users className="h-4 w-4" />
                                            <span>Meeting</span>
                                        </div>
                                    </SelectItem>
                                    <SelectItem value="event">
                                        <div className="flex items-center gap-2">
                                            <Calendar className="h-4 w-4" />
                                            <span>Event</span>
                                        </div>
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="event-title">Title *</Label>
                        <Input
                            id="event-title"
                            placeholder="e.g., Review project proposal"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="rounded-[5px] shadow-none placeholder:italic"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="event-description">Description</Label>
                        <Textarea
                            id="event-description"
                            placeholder="Add notes or details..."
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={3}
                            className="rounded-[5px] shadow-none"
                        />
                    </div>

                    {eventType === "video" ? (
                        <div className="space-y-2">
                            <Label htmlFor="event-date" className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                Due Date *
                            </Label>
                            <Input
                                id="event-date"
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                            />
                            <p className="text-xs text-muted-foreground">
                                Video deadline (end of day)
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 gap-3">
                            <div className="space-y-2">
                                <Label htmlFor="event-date" className="flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    Date *
                                </Label>
                                <Input
                                    id="event-date"
                                    type="date"
                                    value={date}
                                    onChange={(e) => setDate(e.target.value)}
                                    className="rounded-[5px] shadow-none"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="event-time" className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {eventType === "meeting" ? "Start *" : !allDay ? "Start *" : "Start"}
                                </Label>
                                <Input
                                    id="event-time"
                                    type="time"
                                    value={time}
                                    onChange={(e) => setTime(e.target.value)}
                                    disabled={eventType === "event" && allDay}
                                    className="rounded-[5px] shadow-none"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="event-end-time" className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {eventType === "meeting" ? "End *" : !allDay ? "End *" : "End"}
                                </Label>
                                <Input
                                    id="event-end-time"
                                    type="time"
                                    value={endTime}
                                    onChange={(e) => setEndTime(e.target.value)}
                                    disabled={eventType === "event" && allDay}
                                    className="rounded-[5px] shadow-none"
                                />
                            </div>
                        </div>
                    )}

                    {eventType === "meeting" && !checkingGoogleConnection && (
                        <div className="rounded-[5px] border p-3 bg-gray-50 shadow-none">
                            <div className="flex items-start gap-3">
                                {isGoogleConnected ? (
                                    <>
                                        <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-gray-900">Google Calendar Connected</p>
                                            <p className="text-xs text-gray-600 mt-0.5">
                                                This meeting will sync to Google Calendar and generate a real Google Meet link automatically.
                                            </p>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-gray-900">Google Calendar Not Connected</p>
                                            <p className="text-xs text-gray-600 mt-0.5 mb-2">
                                                Connect Google Calendar to auto-sync meetings and get real Google Meet links.
                                            </p>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={handleConnectGoogle}
                                                className="h-7 text-xs !rounded-[5px] shadow-none"
                                            >
                                                Connect Now
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                    I
                    {eventType === "meeting" && (
                        <div className="space-y-3">
                            <Label className="flex items-center gap-1">
                                <Users className="h-3 w-3" />
                                Attendees
                            </Label>

                            {attendees.length > 0 && (
                                <div className="space-y-1.5">
                                    {attendees.map((attendee, index) => (
                                        <div key={index} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-2 rounded-[5px]">
                                            <div className="flex items-center gap-2">
                                                {attendee.type === "internal" ? (
                                                    <span className="px-1.5 py-0.5 text-xs bg-blue-100 text-blue-700 rounded">Team</span>
                                                ) : (
                                                    <span className="px-1.5 py-0.5 text-xs bg-gray-200 text-gray-700 rounded">External</span>
                                                )}
                                                <span>{attendee.name} ({attendee.email})</span>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setAttendees(attendees.filter((_, i) => i !== index))}
                                                className="h-6 w-6 p-0 !rounded-[5px]"
                                            >
                                                ×
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="border rounded-[5px] p-3 space-y-3 shadow-none">
                                <RadioGroup value={attendeeType} onValueChange={(value: string) => setAttendeeType(value as "internal" | "external")}>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="internal" id="internal" />
                                        <Label htmlFor="internal" className="font-normal cursor-pointer">Team Member</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="external" id="external" />
                                        <Label htmlFor="external" className="font-normal cursor-pointer">External Email</Label>
                                    </div>
                                </RadioGroup>

                                <div className="flex gap-2">
                                    {attendeeType === "internal" ? (
                                        <Select value={selectedInternalUser} onValueChange={setSelectedInternalUser}>
                                            <SelectTrigger className="flex-1 rounded-[5px] shadow-none">
                                                <SelectValue placeholder="Select team member" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {projectMembers
                                                    .filter(member => !attendees.find(a => a.email === member.email))
                                                    .map((member) => (
                                                        <SelectItem key={member.id} value={member.id}>
                                                            {member.full_name} ({member.email})
                                                        </SelectItem>
                                                    ))}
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
                                            className="flex-1 rounded-[5px] shadow-none"
                                        />
                                    )}
                                    <Button
                                        type="button"
                                        onClick={handleAddAttendee}
                                        size="sm"
                                        disabled={attendeeType === "internal" ? !selectedInternalUser : !externalEmail.trim()}
                                        className="!rounded-[5px] shadow-none"
                                    >
                                        Add
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {eventType === "event" && (
                        <div className="flex items-center space-x-2">
                            <Checkbox
                                id="all-day"
                                checked={allDay}
                                onCheckedChange={(checked) => setAllDay(checked as boolean)}
                                className="rounded-[5px] shadow-none"
                            />
                            <Label htmlFor="all-day" className="text-sm font-normal cursor-pointer">
                                All day event
                            </Label>
                        </div>
                    )}

                    {eventType === "event" && (
                        <div className="space-y-2">
                            <Label>Event Color</Label>
                            <div className="flex items-start gap-3">
                                <div className="flex flex-col gap-1.5">
                                    <div className="flex gap-1.5">
                                        {predefinedColors.slice(0, 5).map((presetColor) => (
                                            <button
                                                key={presetColor}
                                                type="button"
                                                onClick={() => setColor(presetColor)}
                                                className={`w-7 h-7 rounded-[5px] transition-all shadow-none ${color === presetColor
                                                    ? "ring-2 ring-offset-2 ring-gray-900 scale-110"
                                                    : "hover:scale-105"
                                                    }`}
                                                style={{ backgroundColor: presetColor }}
                                                title={presetColor}
                                            />
                                        ))}
                                    </div>
                                    <div className="flex gap-1.5">
                                        {predefinedColors.slice(5, 10).map((presetColor) => (
                                            <button
                                                key={presetColor}
                                                type="button"
                                                onClick={() => setColor(presetColor)}
                                                className={`w-7 h-7 rounded-[5px] transition-all shadow-none ${color === presetColor
                                                    ? "ring-2 ring-offset-2 ring-gray-900 scale-110"
                                                    : "hover:scale-105"
                                                    }`}
                                                style={{ backgroundColor: presetColor }}
                                                title={presetColor}
                                            />
                                        ))}
                                    </div>
                                </div>

                                <div className="relative">
                                    <Label htmlFor="custom-color" className="sr-only">Custom Color</Label>
                                    <div className="flex items-center gap-2 px-3 py-1.5 border border-gray-200 rounded-[5px] hover:border-gray-300 transition-colors cursor-pointer h-15 shadow-none">
                                        <div
                                            className="w-5 h-5 rounded-[5px] border border-gray-300 shrink-0"
                                            style={{ backgroundColor: color }}
                                        />
                                        <span className="text-xs text-gray-600 whitespace-nowrap">Custom</span>
                                        <input
                                            id="custom-color"
                                            type="color"
                                            value={color}
                                            onChange={(e) => setColor(e.target.value)}
                                            className="absolute inset-0 opacity-0 cursor-pointer"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} className="!rounded-[5px] shadow-none">
                        Cancel
                    </Button>
                    <Button
                        onClick={handleCreateEvent}
                        disabled={submitting}
                        style={{ backgroundColor: '#2563EB', color: '#FFFFFF' }}
                        className="!rounded-[5px] shadow-none hover:bg-[#1d4ed8]"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                {eventType === "video" ? "Adding Video..." : eventType === "meeting" ? "Scheduling..." : "Creating..."}
                            </>
                        ) : (
                            eventType === "video" ? "Add Video" : eventType === "meeting" ? "Schedule Meeting" : "Create Event"
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
