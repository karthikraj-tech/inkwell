interface ErrorBannerProps {
  title?: string;
  message: string;
}

export function ErrorBanner({ title, message }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
    >
      {title ? <p className="font-semibold">{title}</p> : null}
      <p className={title ? "mt-1 break-words leading-relaxed" : "break-words leading-relaxed"}>
        {message}
      </p>
    </div>
  );
}
