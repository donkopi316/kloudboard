import { Skeleton } from "@/components/ui/skeleton";

export function SettingsSkeleton() {
  return (
    <div className="flex h-full overflow-hidden bg-[#fbfbfb]">
      {/* Sidebar — matches SettingsLayout w-[280px] */}
      <aside className="w-[280px] h-full flex-shrink-0 p-3 pr-0 bg-[#fbfbfb]">
        <div className="h-full min-h-0 flex flex-col bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
          <div className="px-3 pt-3 pb-4">
            {/* PROJECT section */}
            <div className="mb-3">
              <div className="px-2 py-1.5">
                <Skeleton className="h-3 w-14" />
              </div>
              <div className="space-y-px">
                <div className="flex items-center gap-3 py-2.5 px-3 rounded-xl bg-gray-100">
                  <Skeleton className="h-4 w-4 rounded" />
                  <Skeleton className="h-3.5 w-16" />
                </div>
              </div>
            </div>
            {/* TEAM section */}
            <div className="mb-3">
              <div className="px-2 py-1.5">
                <Skeleton className="h-3 w-10" />
              </div>
              <div className="space-y-px">
                <div className="flex items-center gap-3 py-2.5 px-3">
                  <Skeleton className="h-4 w-4 rounded" />
                  <Skeleton className="h-3.5 w-28" />
                </div>
                <div className="flex items-center gap-3 py-2.5 px-3">
                  <Skeleton className="h-4 w-4 rounded" />
                  <Skeleton className="h-3.5 w-14" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Content — matches GeneralSection layout */}
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto px-8 py-5">
          <div className="space-y-8">
            {/* Project Details Card */}
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              {/* Logo Row */}
              <div className="flex gap-8 px-6 py-5">
                <div className="w-48 flex-shrink-0 pt-1 space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <div className="flex-1">
                  <Skeleton className="h-14 w-14 rounded-xl" />
                </div>
              </div>

              {/* Name Row */}
              <div className="flex gap-8 px-6 py-5">
                <div className="w-48 flex-shrink-0 pt-2 space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-36" />
                </div>
                <div className="flex-1 max-w-sm">
                  <Skeleton className="h-10 w-full rounded-lg" />
                </div>
              </div>

              {/* Description Row */}
              <div className="flex gap-8 px-6 py-5">
                <div className="w-48 flex-shrink-0 pt-2 space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <div className="flex-1 max-w-md">
                  <Skeleton className="h-[76px] w-full rounded-lg" />
                </div>
              </div>

              {/* Save Footer */}
              <div className="border-t border-gray-200 bg-gray-50/50 px-6 py-3 flex items-center justify-end">
                <Skeleton className="h-8 w-28 rounded-lg" />
              </div>
            </div>

            {/* Danger Zone Card */}
            <div className="border border-gray-200/60 rounded-xl overflow-hidden">
              <div className="px-6 py-4">
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="border-t border-gray-200/60 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-64" />
                  </div>
                  <Skeleton className="h-8 w-28 rounded-lg" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
