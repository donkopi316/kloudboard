export function TrackingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Time period filter */}
      <div className="flex items-center justify-end">
        <div className="h-8 w-24 bg-gray-100 rounded-md" />
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="h-4 w-20 bg-gray-100 rounded" />
              <div className="h-5 w-5 bg-gray-100 rounded" />
            </div>
            <div className="h-9 w-14 bg-gray-100 rounded" />
          </div>
        ))}
      </div>

      {/* Stage distribution + Throughput */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Stage distribution skeleton */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="h-4 w-32 bg-gray-100 rounded mb-5" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-3 w-16 bg-gray-100 rounded" />
                <div className="flex-1 h-5 bg-gray-100 rounded" style={{ width: `${90 - i * 25}%` }} />
              </div>
            ))}
          </div>
          <div className="h-3 w-44 bg-gray-50 rounded mt-4" />
        </div>

        {/* Throughput chart skeleton */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <div className="h-4 w-36 bg-gray-100 rounded" />
            <div className="flex gap-1">
              <div className="h-7 w-10 bg-gray-100 rounded" />
              <div className="h-7 w-10 bg-gray-100 rounded" />
            </div>
          </div>
          <div className="flex items-end gap-3 h-32">
            {[30, 10, 50, 20, 70, 40].map((h, i) => (
              <div key={i} className="flex-1 flex flex-col justify-end">
                <div className="bg-gray-100 rounded-t" style={{ height: `${h}%` }} />
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-3 w-8 bg-gray-50 rounded" />
            ))}
          </div>
        </div>
      </div>

      {/* Team performance skeleton */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <div className="h-4 w-32 bg-gray-100 rounded mb-5" />
        {/* Header row */}
        <div className="flex items-center gap-4 px-5 py-2 border-b border-gray-100">
          <div className="flex-1 h-3 w-16 bg-gray-50 rounded" />
          <div className="w-16 h-3 bg-gray-50 rounded" />
          <div className="w-20 h-3 bg-gray-50 rounded" />
          <div className="w-16 h-3 bg-gray-50 rounded" />
          <div className="w-16 h-3 bg-gray-50 rounded" />
        </div>
        {/* Member rows */}
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4 py-3 px-5 border-b border-gray-100 last:border-b-0">
            <div className="flex items-center gap-2.5 flex-1">
              <div className="h-7 w-7 bg-gray-100 rounded-full" />
              <div className="h-3.5 w-28 bg-gray-100 rounded" />
            </div>
            <div className="w-16 flex justify-center"><div className="h-3.5 w-5 bg-gray-100 rounded" /></div>
            <div className="w-20 flex justify-center"><div className="h-3.5 w-5 bg-gray-100 rounded" /></div>
            <div className="w-16 flex justify-center"><div className="h-3.5 w-8 bg-gray-100 rounded" /></div>
            <div className="w-16 flex justify-center"><div className="h-3.5 w-5 bg-gray-100 rounded" /></div>
          </div>
        ))}
      </div>

      {/* Bottleneck + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Bottleneck skeleton */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="h-4 w-32 bg-gray-100 rounded mb-5" />
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-3 w-16 bg-gray-100 rounded" />
                <div className="flex-1 h-5 bg-gray-100 rounded" style={{ width: `${80 - i * 30}%` }} />
              </div>
            ))}
          </div>
          <div className="h-3 w-40 bg-gray-50 rounded mt-4" />
        </div>

        {/* Activity feed skeleton */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="h-4 w-28 bg-gray-100 rounded mb-5" />
          <div className="space-y-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-start gap-3 py-2.5 px-2">
                <div className="h-6 w-6 bg-gray-100 rounded-full shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="h-3.5 w-32 bg-gray-100 rounded mb-1.5" />
                  <div className="h-3 w-24 bg-gray-50 rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
