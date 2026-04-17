"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Video, Users, Bell, Clock, Calendar as CalendarIcon, Edit2, Trash2, ExternalLink, Loader2, X, DollarSign, RefreshCcw, ArrowRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import { CalendarEvent } from "./calendar-context";
import { buildBoardVideoUrl } from "@/lib/navigation/board-links";

export interface EventDetailPosition {
    x: number;
    y: number;
}

interface EventDetailDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    event: CalendarEvent | null;
    position?: EventDetailPosition | null;
    onEdit: () => void;
    onDelete: () => void | Promise<void>;
    canEdit?: boolean;
    canDelete?: boolean;
}

const POPOVER_WIDTH = 380;
const POPOVER_MARGIN = 16;

export function EventDetailDialog({
    open,
    onOpenChange,
    event,
    position,
    onEdit,
    onDelete,
    canEdit = true,
    canDelete = true,
}: EventDetailDialogProps) {
    const router = useRouter();
    const [isDeleting, setIsDeleting] = useState(false);
    const [mounted, setMounted] = useState(false);
    const cardRef = useRef<HTMLDivElement>(null);
    const [cardStyle, setCardStyle] = useState<React.CSSProperties>({});

    useEffect(() => {
        setMounted(true);
    }, []);

    // Compute position when open/position changes
    useEffect(() => {
        if (!open || !position) return;

        // Wait a tick for the card to render so we can measure its height
        requestAnimationFrame(() => {
            const cardHeight = cardRef.current?.offsetHeight || 400;
            const vw = window.innerWidth;
            const vh = window.innerHeight;

            let left = position.x + 8;
            let top = position.y - cardHeight / 3;

            // Keep within viewport horizontally
            if (left + POPOVER_WIDTH + POPOVER_MARGIN > vw) {
                left = position.x - POPOVER_WIDTH - 8;
            }
            if (left < POPOVER_MARGIN) {
                left = POPOVER_MARGIN;
            }

            // Keep within viewport vertically
            if (top + cardHeight + POPOVER_MARGIN > vh) {
                top = vh - cardHeight - POPOVER_MARGIN;
            }
            if (top < POPOVER_MARGIN) {
                top = POPOVER_MARGIN;
            }

            setCardStyle({ left, top });
        });
    }, [open, position]);

    // Close on Escape
    useEffect(() => {
        if (!open) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onOpenChange(false);
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [open, onOpenChange]);

    if (!event || !open || !mounted) return null;

    const isDeadline = event.type === 'deadline';
    const isMeeting = event.type === 'meeting';
    const isEvent = event.type === 'reminder';
    const isExpense = event.type === 'expense';
    const isSubscription = event.type === 'subscription';
    const isFinancial = isExpense || isSubscription;

    const getEventDate = () => {
        if (isMeeting && event.start_time) {
            return parseISO(event.start_time);
        } else if (isEvent && event.event_date) {
            return parseISO(event.event_date);
        } else if (isDeadline && event.due_date) {
            return parseISO(event.due_date);
        } else if (isFinancial && event.event_date) {
            return parseISO(event.event_date);
        }
        return new Date();
    };

    const getNavigationTarget = () => {
        if (isDeadline) return buildBoardVideoUrl(event.id);
        if (isExpense) return '/economy?tab=expenses';
        if (isSubscription) return '/economy?tab=subscriptions';
        return null;
    };

    const getNavigationLabel = () => {
        if (isDeadline) return 'Open in Board';
        if (isExpense || isSubscription) return 'Open in Economy';
        return null;
    };

    const eventDate = getEventDate();

    const formatRecurrence = () => {
        if (!event?.is_recurring || !event?.recurrence_rule) return null;
        const rule = event.recurrence_rule as any;

        const frequency = String(rule.frequency ?? "").toUpperCase();
        const interval = Number(rule.interval ?? 1);
        const endType = String(rule.endType ?? "NEVER").toUpperCase();

        const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

        const weeklyByWeekday: number[] = Array.isArray(rule.byWeekday)
            ? rule.byWeekday
                  .map((n: any) => Number(n))
                  .filter((n: number) => Number.isFinite(n) && n >= 0 && n <= 6)
            : [];

        const monthlyByMonthDay: number[] = Array.isArray(rule.byMonthDay)
            ? rule.byMonthDay
                  .map((n: any) => Number(n))
                  .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 31)
            : [];

        const defaultWeekday = eventDate.getUTCDay();
        const defaultMonthDay = eventDate.getUTCDate();

        const byWeekday =
            weeklyByWeekday.length > 0 ? Array.from(new Set(weeklyByWeekday)).sort((a, b) => a - b) : [defaultWeekday];
        const byMonthDay =
            monthlyByMonthDay.length > 0 ? Math.trunc(monthlyByMonthDay[0]) : defaultMonthDay;

        const repeatPrefix =
            frequency === "DAILY"
                ? interval <= 1
                    ? "Repeats daily"
                    : `Repeats every ${interval} days`
                : frequency === "WEEKLY"
                  ? interval <= 1
                      ? "Repeats weekly"
                      : `Repeats every ${interval} weeks`
                  : frequency === "MONTHLY"
                    ? interval <= 1
                        ? "Repeats monthly"
                        : `Repeats every ${interval} months`
                    : interval <= 1
                      ? "Repeats yearly"
                      : `Repeats every ${interval} years`;

        let detail = "";
        if (frequency === "WEEKLY") {
            detail = ` on ${byWeekday.map((d) => weekdayLabels[d]).join(", ")}`;
        } else if (frequency === "MONTHLY") {
            detail = ` on day ${byMonthDay}`;
        }

        if (endType === "ON_DATE" && rule.endDate) {
            try {
                const endDateStr = String(rule.endDate);
                const d = /^\d{4}-\d{2}-\d{2}$/.test(endDateStr)
                    ? new Date(
                        Number(endDateStr.slice(0, 4)),
                        Number(endDateStr.slice(5, 7)) - 1,
                        Number(endDateStr.slice(8, 10)),
                      )
                    : parseISO(endDateStr);
                if (!Number.isNaN(d.getTime())) {
                    return `${repeatPrefix}${detail} until ${format(d, "MMM d, yyyy")}`;
                }
            } catch {
                // ignore parse errors
            }
        }

        if (endType === "AFTER_OCCURRENCES" && rule.occurrenceCount) {
            return `${repeatPrefix}${detail} (${rule.occurrenceCount} occurrences)`;
        }

        return `${repeatPrefix}${detail}`;
    };

    const recurrenceText = formatRecurrence();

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

    const typeColor = isMeeting ? "bg-emerald-400" : isDeadline ? "bg-blue-400" : isExpense ? "bg-orange-400" : isSubscription ? "bg-purple-400" : "bg-amber-400";

    const content = (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 z-50"
                onClick={() => onOpenChange(false)}
            />

            {/* Popover card */}
            <div
                ref={cardRef}
                className="fixed z-50 bg-white rounded-2xl shadow-2xl border border-[#E4E7EB] overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150"
                style={{
                    width: POPOVER_WIDTH,
                    ...cardStyle,
                }}
            >
                {/* Top action bar */}
                <div className="flex items-center justify-end gap-1 px-3 pt-3 pb-1">
                    {(isEvent || isMeeting) && canEdit && (
                        <button
                            type="button"
                            onClick={onEdit}
                            className="h-8 w-8 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                        >
                            <Edit2 className="h-4 w-4" />
                        </button>
                    )}
                    {(isEvent || isMeeting) && canDelete && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={isDeleting}
                            className="h-8 w-8 flex items-center justify-center text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                        >
                            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="h-8 w-8 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Title & date */}
                <div className="px-5 pb-3">
                    <div className="flex items-start gap-3">
                        <div className={`w-3 h-3 rounded mt-1.5 shrink-0 ${event.color ? '' : typeColor}`} style={event.color ? { backgroundColor: event.color } : undefined} />
                        <div className="min-w-0 flex-1">
                            <h3 className="text-xl font-semibold text-gray-900 leading-tight">{event.title}</h3>
                            <p className="text-sm text-gray-500 mt-1">
                                {format(eventDate, "EEEE, MMMM d")}
                                {isMeeting && event.start_time && event.end_time && (
                                    <>
                                        {" \u00b7 "}
                                        {format(parseISO(event.start_time), "h:mm a")} – {format(parseISO(event.end_time), "h:mm a")}
                                    </>
                                )}
                                {isEvent && event.event_date && (
                                    <>
                                        {event.all_day ? " \u00b7 All day" : ` \u00b7 ${format(parseISO(event.event_date), "h:mm a")}`}
                                    </>
                                )}
                                {(isMeeting || isEvent) && recurrenceText && (
                                    <>
                                        {" \u00b7 "}
                                        {recurrenceText}
                                    </>
                                )}
                                {isDeadline && " \u00b7 End of day"}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Details section */}
                <div className="px-5 pb-4 space-y-3">
                    {/* Join Meeting */}
                    {isMeeting && event.meet_link && (
                        <a
                            href={event.meet_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors group"
                        >
                            <div className="h-8 w-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
                                <Video className="h-4 w-4 text-emerald-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-emerald-600">Join Meeting</p>
                                <p className="text-[11px] text-gray-400 truncate">{event.meet_link}</p>
                            </div>
                            <ExternalLink className="h-3.5 w-3.5 text-gray-300 group-hover:text-gray-400 shrink-0" />
                        </a>
                    )}

                    {/* Amount (expenses/subscriptions) */}
                    {isFinancial && event.amount != null && (
                        <div className="flex items-center gap-3 px-3">
                            <DollarSign className="h-4 w-4 text-gray-400 shrink-0" />
                            <span className="text-sm font-semibold text-gray-900">${Number(event.amount).toLocaleString()}</span>
                            {event.frequency && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-600">
                                    <RefreshCcw className="h-3 w-3" />
                                    {event.frequency}
                                </span>
                            )}
                        </div>
                    )}

                    {/* Description */}
                    {event.description && (
                        <div className="flex items-start gap-3 px-3">
                            <CalendarIcon className="h-4 w-4 text-gray-400 mt-0.5 shrink-0" />
                            <p className="text-[13px] text-gray-600 leading-relaxed">{event.description}</p>
                        </div>
                    )}

                    {/* Status (deadlines) */}
                    {isDeadline && event.status && (
                        <div className="flex items-center gap-3 px-3">
                            <Clock className="h-4 w-4 text-gray-400 shrink-0" />
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-gray-100 text-gray-700">
                                {event.status}
                            </span>
                        </div>
                    )}

                    {/* Navigation button for deadlines, expenses, subscriptions */}
                    {getNavigationTarget() && (
                        <button
                            type="button"
                            onClick={() => {
                                onOpenChange(false);
                                router.push(getNavigationTarget()!);
                            }}
                            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors group"
                        >
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${isDeadline ? "bg-blue-50" : isExpense ? "bg-orange-50" : "bg-purple-50"
                                }`}>
                                <ArrowRight className={`h-4 w-4 ${isDeadline ? "text-blue-600" : isExpense ? "text-orange-600" : "text-purple-600"
                                    }`} />
                            </div>
                            <span className={`text-sm font-medium ${isDeadline ? "text-blue-600" : isExpense ? "text-orange-600" : "text-purple-600"
                                }`}>{getNavigationLabel()}</span>
                        </button>
                    )}
                </div>
            </div>
        </>
    );

    return createPortal(content, document.body);
}
