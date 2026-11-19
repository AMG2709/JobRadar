import { NextRequest } from "next/server";
import { z } from "zod";
import { createUserClient } from "@/lib/supabase/server";
import { authConfigured } from "@/lib/supabase/config";
import { postRedirect, rejectForm, sameOrigin, smallForm } from "@/lib/auth/forms";

const tokenSchema = z.string().min(20).max(512).regex(/^[A-Za-z0-9_-]+$/);

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return rejectForm();
  if (!authConfigured()) return postRedirect("/login?status=unavailable", request);
  const form = await smallForm(request);
  const token = tokenSchema.safeParse(form?.get("token_hash"));
  if (!token.success) return postRedirect("/login?status=expired", request);
  try {
    const client = await createUserClient();
    const { data, error } = await client.auth.verifyOtp({ token_hash: token.data, type: "email" });
    if (error || !data.user?.email || !data.user.email_confirmed_at || !data.session) return postRedirect("/login?status=expired", request);
    const { data: member, error: memberError } = await client.from("members").select("id").eq("id", data.user.id).maybeSingle();
    if (memberError || !member) {
      await client.auth.signOut({ scope: "local" });
      return postRedirect("/login?status=denied", request);
    }
    return postRedirect("/", request);
  } catch { return postRedirect("/login?status=expired", request); }
}
