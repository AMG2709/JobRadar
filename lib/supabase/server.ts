import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookieOptions, publicSupabaseConfig, secretSupabaseConfig } from "./config";

// Never import from client components. All auth cookies are HttpOnly.
export async function createUserClient() {
  const config = publicSupabaseConfig();
  if (!config) throw new Error("Workspace connection unavailable");
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookieOptions: cookieOptions(),
    cookies: {
      getAll: () => store.getAll(),
      setAll(items) {
        // Server Components are read-only; proxy refreshes their cookies.
        // The route handler context can and must persist login/logout cookies.
        try { for (const { name, value, options } of items) store.set(name, value, { ...options, ...cookieOptions() }); }
        catch { /* Read-only Server Component; proxy owns refresh. */ }
      }
    }
  });
}

// Privileged client is used only for the narrowly scoped login RPC and later
// explicit admin operations; normal data queries always use createUserClient.
export function createPrivilegedClient() {
  const config = secretSupabaseConfig();
  if (!config) throw new Error("Workspace connection unavailable");
  return createClient(config.url, config.secret, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
}
