// Shown while a page loads: the page's shape in flat grey, no shimmer.
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-6 space-y-2">
        <div className="h-7 w-48 rounded bg-raised" />
        <div className="h-4 w-72 max-w-full rounded bg-raised" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-64 rounded-lg border border-line bg-surface lg:col-span-2" />
        <div className="h-64 rounded-lg border border-line bg-surface" />
      </div>
    </div>
  );
}
