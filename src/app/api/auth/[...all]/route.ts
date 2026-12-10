import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { assertTrustedOrigin } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const auth = await getAuth();
  const { GET: handleGet } = toNextJsHandler(auth);
  return handleGet(request);
}

async function handleStateChangingAuthRequest(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  request: Request,
): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) {
    return originError;
  }

  const auth = await getAuth();
  const handlers = toNextJsHandler(auth);
  return handlers[method](request);
}

export async function POST(request: Request): Promise<Response> {
  return handleStateChangingAuthRequest("POST", request);
}

export async function PATCH(request: Request): Promise<Response> {
  return handleStateChangingAuthRequest("PATCH", request);
}

export async function PUT(request: Request): Promise<Response> {
  return handleStateChangingAuthRequest("PUT", request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handleStateChangingAuthRequest("DELETE", request);
}
