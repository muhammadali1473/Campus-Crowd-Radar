// Shown while a page loads: the shape of the page, so nothing jumps when the content arrives.
export default function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-5">
      <div className="h-11 w-64 rounded-xl bg-rule" />
      <div className="h-4 w-96 max-w-full rounded bg-rule" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card h-44" />
        <div className="card h-44" />
      </div>
    </div>
  )
}
