export function SkeletonBlock({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-ivory-200/80 ${className}`}
      aria-hidden="true"
    />
  )
}

export function MetricCardSkeleton() {
  return (
    <div className="bg-white border border-linen-border rounded-xl p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="flex items-center justify-between mb-4">
        <SkeletonBlock className="h-3.5 w-24" />
        <SkeletonBlock className="h-8 w-8 rounded-lg" />
      </div>
      <SkeletonBlock className="h-8 w-16 mb-2" />
      <SkeletonBlock className="h-3 w-32" />
    </div>
  )
}

export function SectionListSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-linen-border/70 bg-ivory-50/50"
        >
          <div className="space-y-2 flex-1">
            <SkeletonBlock className="h-4 w-44" />
            <SkeletonBlock className="h-3 w-64 max-w-full" />
          </div>
          <SkeletonBlock className="h-5 w-20 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  )
}
