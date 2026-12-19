export function PostListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading posts">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-xl border border-stone-200 bg-white p-5 sm:p-6"
        >
          <div className="h-4 w-32 rounded bg-stone-200" />
          <div className="mt-3 h-6 w-3/4 rounded bg-stone-200" />
          <div className="mt-2 h-4 w-full rounded bg-stone-100" />
          <div className="mt-1.5 h-4 w-5/6 rounded bg-stone-100" />
          <div className="mt-4 flex gap-2">
            <div className="h-6 w-16 rounded-full bg-stone-100" />
            <div className="h-6 w-20 rounded-full bg-stone-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
