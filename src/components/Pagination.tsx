import Link from "next/link";

interface PaginationProps {
  basePath: string;
  page: number;
  totalPages: number;
  searchParams?: Record<string, string | undefined>;
}

function buildHref(
  basePath: string,
  targetPage: number,
  searchParams: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value) {
      params.set(key, value);
    }
  }
  if (targetPage > 1) {
    params.set("page", String(targetPage));
  } else {
    params.delete("page");
  }
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function Pagination({
  basePath,
  page,
  totalPages,
  searchParams = {},
}: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Pagination"
      className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5 text-sm"
    >
      <p className="text-stone-600">
        Page <strong className="text-stone-900">{page}</strong> of{" "}
        <strong className="text-stone-900">{totalPages}</strong>
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link
            href={buildHref(basePath, page - 1, searchParams)}
            className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 font-medium text-stone-800 transition-colors hover:bg-stone-100"
          >
            Previous
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="rounded-lg border border-stone-200 bg-stone-100 px-3.5 py-1.5 font-medium text-stone-400"
          >
            Previous
          </span>
        )}
        {page < totalPages ? (
          <Link
            href={buildHref(basePath, page + 1, searchParams)}
            className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 font-medium text-stone-800 transition-colors hover:bg-stone-100"
          >
            Next
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="rounded-lg border border-stone-200 bg-stone-100 px-3.5 py-1.5 font-medium text-stone-400"
          >
            Next
          </span>
        )}
      </div>
    </nav>
  );
}
