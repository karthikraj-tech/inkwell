import { NextResponse } from "next/server";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}

/**
 * Returns a consistent JSON success response.
 */
export function jsonSuccess<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

/**
 * Returns a consistent JSON error response without leaking stack traces or internals.
 */
export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, string[]>,
): NextResponse<ApiErrorBody> {
  const body: ApiErrorBody = details
    ? { error: { code, message, details } }
    : { error: { code, message } };

  return NextResponse.json(body, { status });
}
