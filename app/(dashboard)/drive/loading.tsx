import { Skeleton } from "@/components/ui/skeleton";
import {
  PageLayout,
  PageNavbar,
  PageContentFullHeight,
} from "@/components/page-layout";

export default function DriveLoading() {
  return (
    <PageLayout>
      <PageNavbar title="Drive" />
      <PageContentFullHeight>
        <div className="flex h-full overflow-hidden bg-[#fbfbfb]">
          {/* Sidebar skeleton — matches DriveSidebar w-[340px] */}
          <aside className="w-[340px] h-full flex-shrink-0 p-3 pr-0 bg-[#fbfbfb] hidden lg:block">
            <div className="h-full flex flex-col bg-white rounded-xl border border-gray-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
              <div className="p-3 space-y-1">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center gap-2.5 px-2 py-2">
                    <Skeleton className="h-4 w-4 rounded" />
                    <Skeleton className="h-3.5 flex-1 rounded" style={{ maxWidth: `${70 + i * 10}px` }} />
                  </div>
                ))}
              </div>
              <div className="border-t border-gray-100 mx-3" />
              <div className="p-3 space-y-1">
                <div className="px-2 py-1">
                  <Skeleton className="h-3 w-16 rounded" />
                </div>
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="flex items-center gap-2.5 px-2 py-2">
                    <Skeleton className="h-4 w-4 rounded" />
                    <Skeleton className="h-3.5 rounded" style={{ width: `${60 + i * 20}px` }} />
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* Main content skeleton */}
          <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto p-5">
              <div className="flex items-center gap-3 mb-5">
                <Skeleton className="h-8 w-24 rounded-lg" />
                <Skeleton className="h-8 w-20 rounded-lg" />
                <div className="ml-auto flex items-center gap-2">
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <Skeleton className="h-8 w-8 rounded-lg" />
                </div>
              </div>
              <div className="space-y-2">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-3 rounded-lg">
                    <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                    <Skeleton className="h-3.5 flex-1 rounded" style={{ maxWidth: `${120 + i * 30}px` }} />
                    <Skeleton className="h-3 w-16 rounded ml-auto" />
                  </div>
                ))}
              </div>
            </div>
          </main>
        </div>
      </PageContentFullHeight>
    </PageLayout>
  );
}
