export default function PostLoading() {
  return (
    <main className="mx-auto max-w-[70ch] animate-pulse px-4 py-8 sm:px-6 sm:py-12">
      <div className="h-4 w-28 rounded bg-stone-200" />
      <div className="mt-6 h-10 w-5/6 rounded bg-stone-200" />
      <div className="mt-3 h-5 w-full rounded bg-stone-100" />
      <div className="mt-6 h-64 w-full rounded-xl bg-stone-200" />
      <div className="mt-8 space-y-3">
        <div className="h-4 w-full rounded bg-stone-100" />
        <div className="h-4 w-11/12 rounded bg-stone-100" />
        <div className="h-4 w-4/5 rounded bg-stone-100" />
      </div>
    </main>
  );
}
