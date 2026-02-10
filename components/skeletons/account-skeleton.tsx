import { Skeleton } from "@/components/ui/skeleton";

export function AccountSkeleton() {
  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="space-y-2">
        <Skeleton className="h-7 w-32 rounded-lg" />
        <Skeleton className="h-4 w-72 rounded-lg" />
      </div>

      {/* Profile card */}
      <div className="border border-gray-200/80 rounded-xl overflow-hidden">
        {/* Avatar row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 space-y-2 pt-1">
            <Skeleton className="h-4 w-24 rounded-lg" />
            <Skeleton className="h-3 w-36 rounded-lg" />
          </div>
          <div className="flex-1">
            <Skeleton className="h-16 w-16 rounded-full" />
          </div>
        </div>

        {/* Name row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 space-y-2 pt-2">
            <Skeleton className="h-4 w-20 rounded-lg" />
            <Skeleton className="h-3 w-28 rounded-lg" />
          </div>
          <div className="flex-1 max-w-sm">
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        </div>

        {/* Email row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 space-y-2 pt-2">
            <Skeleton className="h-4 w-16 rounded-lg" />
            <Skeleton className="h-3 w-32 rounded-lg" />
          </div>
          <div className="flex-1 max-w-sm">
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        </div>

        {/* Member since row */}
        <div className="flex gap-8 px-6 py-5">
          <div className="w-48 flex-shrink-0 pt-2">
            <Skeleton className="h-4 w-24 rounded-lg" />
          </div>
          <div className="flex-1 max-w-sm pt-2">
            <Skeleton className="h-4 w-40 rounded-lg" />
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 bg-gray-50/30 px-6 py-3 flex items-center justify-end">
          <Skeleton className="h-8 w-28 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function BillingSkeleton() {
  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="space-y-2">
        <Skeleton className="h-7 w-24 rounded-lg" />
        <Skeleton className="h-4 w-64 rounded-lg" />
      </div>

      {/* Team Usage card */}
      <div className="border border-gray-200/80 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-24 rounded-lg" />
            <Skeleton className="h-3 w-48 rounded-lg" />
          </div>
          <Skeleton className="h-8 w-32 rounded-lg" />
        </div>

        <div className="border-t border-gray-100 px-6 py-4 space-y-5">
          {[1, 2].map((i) => (
            <div key={i} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-4 w-4 rounded" />
                  <Skeleton className="h-4 w-28 rounded-lg" />
                </div>
                <Skeleton className="h-3 w-20 rounded-lg" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
          ))}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-20 rounded-lg" />
            </div>
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        </div>

        <div className="border-t border-gray-100 bg-gray-50/30 px-6 py-3 flex items-center justify-between">
          <Skeleton className="h-4 w-28 rounded-lg" />
          <Skeleton className="h-6 w-16 rounded-lg" />
        </div>
      </div>

      {/* Subscription card */}
      <div className="border border-gray-200/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 space-y-1.5">
          <Skeleton className="h-4 w-28 rounded-lg" />
          <Skeleton className="h-3 w-56 rounded-lg" />
        </div>
        <div className="border-t border-gray-100 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-4 w-32 rounded-lg" />
              <Skeleton className="h-3 w-48 rounded-lg" />
            </div>
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Pricing card */}
      <div className="border border-gray-200/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 space-y-1.5">
          <Skeleton className="h-4 w-32 rounded-lg" />
          <Skeleton className="h-3 w-48 rounded-lg" />
        </div>
        <div className="border-t border-gray-100 px-6 py-4">
          <div className="grid gap-3 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-4 border border-gray-100 rounded-xl space-y-2.5">
                <Skeleton className="h-4 w-28 rounded-lg" />
                <Skeleton className="h-7 w-16 rounded-lg" />
                <Skeleton className="h-3 w-36 rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function MembersSkeleton() {
  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="space-y-2">
        <Skeleton className="h-7 w-48 rounded-lg" />
        <Skeleton className="h-4 w-80 rounded-lg" />
      </div>

      {/* Summary cards */}
      <div className="grid gap-3 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="border border-gray-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-7 rounded-lg" />
              <Skeleton className="h-4 w-28 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-8 rounded-lg" />
            <Skeleton className="h-3 w-40 rounded-lg" />
          </div>
        ))}
      </div>

      {/* Project group */}
      <div className="border border-gray-200/80 rounded-xl overflow-hidden">
        <div className="px-6 py-4 flex items-center gap-3">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32 rounded-lg" />
            <Skeleton className="h-3 w-20 rounded-lg" />
          </div>
        </div>
        <div className="border-t border-gray-100">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={`flex items-center justify-between px-6 py-3 ${i < 3 ? "border-b border-gray-50" : ""}`}
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32 rounded-lg" />
                  <Skeleton className="h-3 w-44 rounded-lg" />
                </div>
              </div>
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotificationsSkeleton() {
  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="space-y-2">
        <Skeleton className="h-7 w-36 rounded-lg" />
        <Skeleton className="h-4 w-72 rounded-lg" />
      </div>

      {/* Notification cards */}
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="border border-gray-200/80 rounded-xl overflow-hidden">
          <div className="px-6 py-4 flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-36 rounded-lg" />
              <Skeleton className="h-3 w-56 rounded-lg" />
            </div>
          </div>
          <div className="border-t border-gray-100 px-6 py-4 space-y-4">
            {[1, 2, 3].map((j) => (
              <div key={j} className="flex items-center justify-between">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32 rounded-lg" />
                  <Skeleton className="h-3 w-52 rounded-lg" />
                </div>
                <Skeleton className="h-5 w-9 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Save footer */}
      <div className="border border-gray-200/80 rounded-xl bg-gray-50/30 px-6 py-3 flex items-center justify-end">
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
    </div>
  );
}
