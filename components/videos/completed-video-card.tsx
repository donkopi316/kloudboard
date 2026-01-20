"use client";

import { format } from "date-fns";
import { Check, Calendar, ImageIcon } from "lucide-react";
interface CompletedVideoCardProps {
    video: {
        id: string;
        title: string;
        completed_at?: string;
        archived_at?: string;
        updated_at?: string;
        attachments?: Array<{
            id: string;
            file_url: string;
            is_cover?: boolean;
        }>;
    };
    onClick: () => void;
}

export function CompletedVideoCard({ video, onClick }: CompletedVideoCardProps) {
    const coverImage = video.attachments?.find((a: any) => a.is_cover)?.file_url;
    const completedDate = video.completed_at || video.archived_at || video.updated_at;

    return (
        <div
            onClick={onClick}
            className="group relative flex gap-3 p-3 rounded-xl border border-border/40 bg-card/40 hover:bg-card/60 hover:border-border/80 hover:shadow-md transition-all duration-200 cursor-pointer overflow-hidden backdrop-blur-sm"
        >
            <div className="relative h-16 w-24 flex-shrink-0 rounded-lg overflow-hidden bg-muted/50 border border-border/50">
                {coverImage ? (
                    <img
                        src={coverImage}
                        alt={video.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                ) : (
                    <div className="h-full w-full flex items-center justify-center text-muted-foreground/30">
                        <ImageIcon className="h-6 w-6" />
                    </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>

            <div className="flex flex-col justify-center min-w-0 flex-1 gap-1">
                <h4 className="text-sm font-medium leading-tight truncate text-foreground group-hover:text-primary transition-colors">
                    {video.title}
                </h4>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                        <Check className="h-3 w-3 text-green-500" />
                        <span className="text-green-600/80 font-medium">Completed</span>
                    </div>

                    {completedDate && (
                        <>
                            <span className="text-border">•</span>
                            <div className="flex items-center gap-1" title={format(new Date(completedDate), "PPP p")}>
                                <Calendar className="h-3 w-3" />
                                <span>{format(new Date(completedDate), "MMM d")}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>

            <div className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200">
                <div className="h-1.5 w-1.5 rounded-full bg-primary" />
            </div>
        </div>
    );
}
