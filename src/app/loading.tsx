import { PostListSkeleton } from "@/components/LoadingSkeleton";

export default function HomeLoading() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 animate-pulse space-y-3">
        <div className="h-3 w-32 rounded bg-stone-200" />
        <div className="h-9 w-3/4 rounded bg-stone-200" />
        <div className="h-4 w-2/3 rounded bg-stone-100" />
      </div>
      <PostListSkeleton count={4} />
    </main>
  );
}
