"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, ArrowRight, Calendar, CheckCircle2 } from "lucide-react";

interface KanbanVideo {
  id: string;
  title: string;
  status: string;
  is_completed?: boolean;
  is_archived?: boolean;
  due_date?: string;
  checklist_stats?: { total: number; completed: number };
  comment_count?: number;
  assignees?: Array<{
    user_id: string;
    user?: { email: string; full_name?: string; avatar_url?: string };
  }>;
}

interface MyCardsWidgetProps {
  videos: KanbanVideo[];
  loading: boolean;
}

export function MyCardsWidget({ videos, loading }: MyCardsWidgetProps) {
  const router = useRouter();
  const display = videos.slice(0, 5);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden h-full flex flex-col">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-gray-500" />
          <h3 className="text-sm font-semibold text-gray-900">My Cards</h3>
        </div>
        <Link
          href="/dashboard/board"
          className="text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
        >
          View board
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 px-3 py-2">
        {loading ? (
          <div className="space-y-2 p-1">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-12 bg-gray-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : display.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-8 px-4">
            <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
              <CheckCircle2 className="h-5 w-5 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-900 mb-1">No cards assigned</p>
            <p className="text-xs text-gray-500 text-center">
              Board cards assigned to you will appear here
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {display.map((video) => {
              const isOverdue = video.due_date && new Date(video.due_date) < new Date();
              return (
                <div
                  key={video.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={() => router.push(`/dashboard/board?video=${video.id}`)}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800 truncate">{video.title}</p>
                  </div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-700 shrink-0">
                    {video.status}
                  </span>
                  {video.due_date && (
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] shrink-0 ${
                        isOverdue ? "text-red-600" : "text-gray-500"
                      }`}
                    >
                      <Calendar className="h-3 w-3" />
                      {new Date(video.due_date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {videos.length > 5 && (
          <Link
            href="/dashboard/board"
            className="block text-center text-xs text-gray-400 hover:text-gray-600 py-2 transition-colors"
          >
            +{videos.length - 5} more
          </Link>
        )}
      </div>
    </div>
  );
}
