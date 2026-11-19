import "server-only";

export function publicSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") return null;
    return { url: parsed.origin, key };
  } catch { return null; }
}

export function appOrigin(): string | null {
  // Render provides the stable public URL at runtime. Never derive the
  // canonical origin from a request's Host or X-Forwarded-Host header.
  const explicit = process.env.APP_URL?.trim();
  const raw = explicit || (process.env.RENDER === "true" ? process.env.RENDER_EXTERNAL_URL?.trim() : undefined);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return null;
    if (!explicit && (url.protocol !== "https:" || !url.hostname.endsWith(".onrender.com") || url.port)) return null;
    return url.origin;
  } catch { return null; }
}

export function secretSupabaseConfig() {
  const base = publicSupabaseConfig();
  const secret = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!base || !secret || secret === base.key) return null;
  return { url: base.url, secret };
}

export function authConfigured() { return Boolean(publicSupabaseConfig() && secretSupabaseConfig() && appOrigin()); }
export function cookieOptions() { return { httpOnly: true, sameSite: "lax" as const, secure: appOrigin()?.startsWith("https:") !== false, path: "/" }; }
