import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookieOptions, publicSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:",
    `connect-src 'self'${publicSupabaseConfig()?.url ? " " + publicSupabaseConfig()?.url : ""}${dev ? " ws: wss:" : ""}`,
    "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'",
    "form-action 'self'", "frame-ancestors 'none'"
  ].join("; ");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  // Refresh Supabase's verified auth token and forward both request and
  // response cookies. Server layouts still perform live membership checks.
  const supabaseConfig = publicSupabaseConfig();
  const responseCookies: { name: string; value: string; options: Parameters<NextResponse["cookies"]["set"]>[2] }[] = [];
  if (supabaseConfig) {
    try {
      const client = createServerClient(supabaseConfig.url, supabaseConfig.key, {
        cookieOptions: cookieOptions(),
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(items) {
            for (const { name, value, options } of items) {
              request.cookies.set(name, value);
              responseCookies.push({ name, value, options: { ...options, ...cookieOptions() } });
            }
          }
        }
      });
      await client.auth.getClaims();
    } catch { /* Protected layouts and handlers fail closed if session is unavailable. */ }
    const currentCookie = request.headers.get("cookie");
    if (currentCookie) requestHeaders.set("cookie", currentCookie);
    else requestHeaders.delete("cookie");
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const item of responseCookies) response.cookies.set(item.name, item.value, item.options);
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icons/|manifest.webmanifest|robots.txt|sw.js|offline.html|api/health$).*)"] };
