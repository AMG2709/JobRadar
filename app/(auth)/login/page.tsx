import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MailCheck, ShieldCheck, LockKeyhole, Sparkles } from "lucide-react";
import { authConfigured } from "@/lib/supabase/config";
import { getMember } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth-forms";
export const metadata: Metadata = { title: "Sign in" };

const messages: Record<string, { text: string; good?: boolean }> = {
  sent: { text: "If this address is approved, a sign-in link will arrive shortly. Check your inbox and spam folder. Wait at least one minute before trying again.", good: true },
  invalid: { text: "Enter a valid email address." },
  expired: { text: "This sign-in link is invalid, expired or already used. Request a new one." },
  denied: { text: "This account is not authorized to access JobRadar." },
  unavailable: { text: "Sign-in is temporarily unavailable. Check your setup or try again later." },
  signed_out: { text: "You have signed out of this device.", good: true },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  const params = await searchParams;
  const status = typeof params.status === "string" ? params.status : "";
  // A signed-out response must remain visible even if the browser had an old cookie.
  const member = status === "signed_out" ? null : await getMember();
  if (member) redirect(member.onboarded ? "/" : "/onboarding");
  const configured = authConfigured();
  const message = messages[status];
  return <div className="auth-grid"><section className="auth-story"><p className="hero-pill"><Sparkles size={15}/> YOUR NEXT OPPORTUNITY</p><h1>Make your next move <span>count.</span></h1><p>Find the right telecom roles, understand how you match, and manage applications with clarity.</p><div className="auth-story-features"><span><ShieldCheck size={20}/> Private by design</span><span><LockKeyhole size={20}/> No public registration</span><span><MailCheck size={20}/> Passwordless access</span></div><div className="auth-radar" aria-hidden="true"><i/><i/><i/><b/></div></section>
    <section className="panel auth-card"><div className="assistant-mark"><MailCheck size={25}/></div><p className="eyebrow">WELCOME TO JOBRADAR</p><h2>Sign in to your workspace</h2><p className="auth-description">Enter your approved email. We’ll send a secure, one-time sign-in link.</p>
      {!configured && <div className="auth-message error" role="alert">The workspace connection is not configured yet. Complete the Stage 3 environment setup before signing in.</div>}
      {message && <div className={`auth-message ${message.good ? "success" : "error"}`} role={message.good ? "status" : "alert"}>{message.text}</div>}
      <LoginForm configured={configured}/><div className="auth-divider"/><p className="auth-footnote"><ShieldCheck size={16}/> Only invited members have access. No password or public registration is required.</p>
    </section></div>;
}
