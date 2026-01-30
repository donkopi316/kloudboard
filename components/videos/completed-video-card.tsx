"use client";

import { format } from "date-fns";
import { Check } from "lucide-react";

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
            file_type?: string;
        }>;
    };
    onClick: () => void;
}

export function CompletedVideoCard({ video, onClick }: CompletedVideoCardProps) {
    const coverImage = video.attachments?.find((a: any) => a.is_cover)?.file_url
        || video.attachments?.find((a: any) =>
            a.file_type === 'image' || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(a.file_url)
        )?.file_url;
    const completedDate = video.completed_at || video.archived_at || video.updated_at;
    const imageCount = video.attachments?.filter((a: any) =>
        a.file_type === 'image' || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(a.file_url)
    ).length || 0;

    return (
        <div
            onClick={onClick}
            className="group p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-100 hover:border-gray-200 transition-all cursor-pointer"
        >
            <div className="flex gap-2.5">
                {/* Content */}
                <div className="flex flex-col justify-center min-w-0 flex-1 gap-1">
                    <div className="flex items-start gap-2">
                        <div className="h-4 w-4 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Check className="h-2.5 w-2.5 text-gray-500" />
                        </div>
                        <h4 className="text-[13px] font-medium leading-tight text-gray-600 line-clamp-2 group-hover:text-gray-800 transition-colors">
                            {video.title}
                        </h4>
                    </div>

                    {completedDate && (
                        <p className="text-[11px] text-gray-400 ml-6">
                            {format(new Date(completedDate), "MMM d, yyyy")}
                        </p>
                    )}
                </div>

                {/* Thumbnail */}
                {coverImage && (
                    <div className="relative h-10 w-10 flex-shrink-0 rounded-lg overflow-hidden bg-gray-200">
                        <img
                            src={coverImage}
                            alt={video.title}
                            className="h-full w-full object-cover opacity-75 group-hover:opacity-100 transition-opacity"
                        />
                        {imageCount > 1 && (
                            <div className="absolute bottom-0 right-0 bg-black/60 text-white text-[9px] font-medium px-1 py-0.5 rounded-tl">
                                +{imageCount - 1}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
