import { PostListSkeleton } from "@/components/LoadingSkeleton";

export default function DashboardLoading() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 animate-pulse space-y-2">
        <div className="h-8 w-40 rounded bg-stone-200" />
        <div className="h-4 w-64 rounded bg-stone-100" />
      </div>
      <PostListSkeleton count={3} />
    </main>
  );
}
