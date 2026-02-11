"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Video, Users, Bell, Clock, Calendar as CalendarIcon, Edit2, Trash2, ExternalLink, Loader2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { CalendarEvent } from "./calendar-context";

interface EventDetailDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    event: CalendarEvent | null;
    onEdit: () => void;
    onDelete: () => void | Promise<void>;
    canEdit?: boolean;
    canDelete?: boolean;
}

export function EventDetailDialog({
    open,
    onOpenChange,
    event,
    onEdit,
    onDelete,
    canEdit = true,
    canDelete = true,
}: EventDetailDialogProps) {
    const [isDeleting, setIsDeleting] = useState(false);

    if (!event) return null;

    const isDeadline = event.type === 'deadline';
    const isMeeting = event.type === 'meeting';
    const isEvent = event.type === 'reminder';

    const getEventDate = () => {
        if (isMeeting && event.start_time) {
            return parseISO(event.start_time);
        } else if (isEvent && event.event_date) {
            return parseISO(event.event_date);
        } else if (isDeadline && event.due_date) {
            return parseISO(event.due_date);
        }
        return new Date();
    };

    const eventDate = getEventDate();

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            const result = onDelete();
            if (result instanceof Promise) {
                await result;
            }
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px] bg-white">
                <DialogHeader>
                    { }
                    <div className="flex items-center gap-2 mb-2">
                        {isDeadline && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                                <Video className="h-3 w-3" />
                                Video Deadline
                            </span>
                        )}
                        {isMeeting && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-100">
                                <Users className="h-3 w-3" />
                                Meeting
                            </span>
                        )}
                        {isEvent && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-100"
                                style={event.color ? { backgroundColor: event.color + '15', color: event.color, borderColor: event.color + '30' } : {}}
                            >
                                <Bell className="h-3 w-3" />
                                Event
                            </span>
                        )}
                    </div>

                    <DialogTitle className="text-2xl font-bold">{event.title}</DialogTitle>
                    <DialogDescription className="sr-only">
                        {isDeadline ? 'Video deadline details' : isMeeting ? 'Meeting details' : 'Event details'} for {format(eventDate, "EEEE, MMMM d, yyyy")}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 pt-4">
                    { }
                    <div className="flex items-start gap-3 text-sm">
                        <CalendarIcon className="h-5 w-5 text-gray-400 mt-0.5" />
                        <div>
                            <p className="font-medium text-gray-900">{format(eventDate, "EEEE, MMMM d, yyyy")}</p>
                            {isMeeting && event.start_time && event.end_time && (
                                <p className="text-gray-600 flex items-center gap-1 mt-1">
                                    <Clock className="h-4 w-4" />
                                    {format(parseISO(event.start_time), "h:mm a")} - {format(parseISO(event.end_time), "h:mm a")}
                                </p>
                            )}
                            {isEvent && event.event_date && (
                                <p className="text-gray-600 flex items-center gap-1 mt-1">
                                    <Clock className="h-4 w-4" />
                                    {event.all_day ? "All day" : format(parseISO(event.event_date), "h:mm a")}
                                </p>
                            )}
                            {isDeadline && event.due_date && (
                                <p className="text-gray-600 flex items-center gap-1 mt-1">
                                    <Video className="h-4 w-4" />
                                    Deadline (end of day)
                                </p>
                            )}
                        </div>
                    </div>

                    { }
                    {event.description && (
                        <div className="bg-gray-50 px-4 py-3 rounded-lg">
                            <p className="text-sm text-gray-700 leading-relaxed">{event.description}</p>
                        </div>
                    )}

                    { }
                    {isDeadline && event.status && (
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-gray-600">Status:</span>
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700">
                                {event.status}
                            </span>
                        </div>
                    )}

                    { }
                    {isMeeting && event.meet_link && (
                        <a
                            href={event.meet_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-green-700 bg-green-50 hover:bg-green-100 rounded-lg transition-colors w-full justify-center"
                        >
                            <Video className="h-4 w-4" />
                            Join Meeting
                            <ExternalLink className="h-3 w-3" />
                        </a>
                    )}
                </div>

                { }
                <div className="flex gap-2 pt-4 border-t">
                    <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1">
                        Close
                    </Button>
                    {(isEvent) && (canEdit || canDelete) && (
                        <>
                            {canEdit && (
                                <Button variant="outline" onClick={onEdit}>
                                    <Edit2 className="h-4 w-4 mr-2" />
                                    Edit
                                </Button>
                            )}
                            {canDelete && (
                                <Button variant="outline" onClick={handleDelete} disabled={isDeleting} className="text-red-600 hover:text-red-700 hover:bg-red-50">
                                    {isDeleting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
                                    Delete
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
