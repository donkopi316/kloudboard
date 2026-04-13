"use client";

import { useRouter } from "next/navigation";
import { Inbox, Clock, AlertCircle, CheckSquare, Eye, MessageSquare } from "lucide-react";
import type { InboxItem } from "@/hooks/use-inbox-items";

interface InboxSidebarProps {
  inboxItems: InboxItem[];
  loading?: boolean;
  onItemClick?: (videoId: string) => void;
}

export function InboxSidebar({ inboxItems, loading, onItemClick }: InboxSidebarProps) {
  const router = useRouter();

  const handleClick = (videoId: string) => {
    if (onItemClick) {
      onItemClick(videoId);
    } else {
      router.push(`/board?video=${videoId}`);
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-[280px] shrink-0 bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col h-full min-h-0">
        <div className="px-5 py-4 border-b border-gray-100">
          <div className="h-4 bg-gray-200 rounded w-20 animate-pulse" />
        </div>
        <div className="p-4 flex-1">
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[280px] shrink-0 bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col h-full min-h-0">
      <div className="px-5 py-4 border-b border-gray-100 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-gray-500" />
            <h3 className="text-sm font-semibold">Inbox</h3>
          </div>
          {inboxItems.length > 0 ? (
            <span className="text-xs font-medium text-white bg-[#2563EB] px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
              {inboxItems.length}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto min-h-0">
        {inboxItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-4">
            <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
              <CheckSquare className="h-5 w-5 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-900 mb-1">All caught up!</p>
            <p className="text-xs text-gray-500 text-center">
              No pending items need your attention
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {inboxItems.slice(0, 10).map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => handleClick(item.videoId)}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 h-7 w-7 rounded-lg flex items-center justify-center shrink-0 bg-blue-50">
                    {item.type === "overdue" && <AlertCircle className="h-3.5 w-3.5 text-[#2563EB]" />}
                    {item.type === "due_soon" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                    {item.type === "deadline_reminder" && <Clock className="h-3.5 w-3.5 text-[#2563EB]" />}
                    {item.type === "incomplete_checklist" && <CheckSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                    {item.type === "needs_review" && <Eye className="h-3.5 w-3.5 text-[#2563EB]" />}
                    {item.type === "new_comment" && <MessageSquare className="h-3.5 w-3.5 text-[#2563EB]" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{item.title}</p>
                    <p className="text-xs text-gray-500 truncate">{item.subtitle}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
