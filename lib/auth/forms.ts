import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { appOrigin } from "@/lib/supabase/config";

// Canonical origin only; never trust a user-supplied redirect/forwarded host.
export function sameOrigin(request: NextRequest) {
  const origin = appOrigin();
  return Boolean(origin && (request.headers.get("origin") === origin || (process.env.CODESPACES === "true" && origin === `https://${process.env.CODESPACE_NAME}-3000.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}` && request.headers.get("origin") === "https://localhost:3000" && request.headers.get("sec-fetch-site") === "same-origin")));
}

export function postRedirect(path: string, request: NextRequest) {
  // Fallback is used only when configuration is missing, for safe error pages.
  const base = appOrigin() ?? request.nextUrl.origin;
  return NextResponse.redirect(new URL(path, base), 303);
}

export function rejectForm() { return new NextResponse("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } }); }

export async function smallForm(request: NextRequest): Promise<URLSearchParams | null> {
  const type = request.headers.get("content-type")?.split(";")[0].trim();
  if (type !== "application/x-www-form-urlencoded") return null;
  const declared = Number(request.headers.get("content-length") || 0);
  if (!Number.isFinite(declared) || declared > 16384 || !request.body) return null;
  try {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return new URLSearchParams(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch { return null; }
}
