import { NextRequest } from "next/server";
import { createUserClient } from "@/lib/supabase/server";
import { postRedirect, rejectForm, sameOrigin } from "@/lib/auth/forms";
import { cookies } from "next/headers";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return rejectForm();
  try { const client = await createUserClient(); await client.auth.signOut({ scope: "local" }); } catch { /* Clear the local cookie even when Auth is temporarily unavailable. */ }
  const store = await cookies();
  for (const cookie of store.getAll()) if (/^sb-[A-Za-z0-9_-]+-auth-token(?:\.\d+)?(?:-code-verifier)?$/.test(cookie.name)) store.delete(cookie.name);
  return postRedirect("/login?status=signed_out", request);
}
