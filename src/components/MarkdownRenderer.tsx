import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { isSafeImageUrl, isSafeLinkUrl } from "@/lib/markdown";

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <h2 className="mt-8 mb-3 font-serif text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 className="mt-8 mb-3 font-serif text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-6 mb-2 text-lg font-semibold text-stone-900">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="my-4 break-words text-[1.03rem] leading-8 text-stone-800">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="my-4 list-disc space-y-2 pl-6 text-stone-800 leading-7">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-4 list-decimal space-y-2 pl-6 text-stone-800 leading-7">
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-5 border-l-4 border-teal-700 bg-teal-50/50 py-1 pr-4 pl-4 italic text-stone-700">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => {
    const safeHref = href && isSafeLinkUrl(href) ? href : undefined;
    if (!safeHref) {
      return <span className="text-stone-700 underline decoration-dotted">{children}</span>;
    }
    const isExternal = /^https?:\/\//i.test(safeHref);
    return (
      <a
        href={safeHref}
        target={isExternal ? "_blank" : undefined}
        rel={isExternal ? "noopener noreferrer nofollow" : undefined}
        className="break-words font-medium text-teal-700 underline decoration-teal-700/40 underline-offset-2 transition-colors hover:text-teal-900 hover:decoration-teal-900"
      >
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => {
    const safeSrc = typeof src === "string" && isSafeImageUrl(src) ? src : null;
    if (!safeSrc) {
      return null;
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={safeSrc}
        alt={alt ?? ""}
        loading="lazy"
        className="my-6 max-w-full rounded-xl border border-stone-200 object-cover"
      />
    );
  },
  pre: ({ children }) => (
    <pre className="my-5 overflow-x-auto rounded-lg border border-stone-200 bg-stone-900 p-4 font-mono text-sm leading-relaxed text-stone-100">
      {children}
    </pre>
  ),
  code: ({ className, children }) => {
    const isBlock = Boolean(className?.includes("language-"));
    if (isBlock) {
      return <code className={className}>{children}</code>;
    }
    return (
      <code className="break-words rounded bg-stone-200/70 px-1.5 py-0.5 font-mono text-[0.88em] text-stone-900">
        {children}
      </code>
    );
  },
  hr: () => <hr className="my-8 border-stone-200" />,
  table: ({ children }) => (
    <div className="my-6 w-full overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse border border-stone-200 text-sm">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-stone-200 bg-stone-100 px-3 py-2 text-left font-semibold text-stone-900">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-stone-200 px-3 py-2 text-stone-700">
      {children}
    </td>
  ),
};

/**
 * Safe Markdown renderer that works on both Server and Client Components.
 * Raw HTML is skipped completely (no rehype-raw, no dangerouslySetInnerHTML),
 * and links/images are filtered strictly through URL safety validators.
 */
export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="min-w-0 max-w-none">
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        urlTransform={(url, key) => {
          if (key === "src") {
            return isSafeImageUrl(url) ? url : "";
          }
          return isSafeLinkUrl(url) ? url : "";
        }}
        components={MARKDOWN_COMPONENTS}
      >
        {content}
      </Markdown>
    </div>
  );
}
