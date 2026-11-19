import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogOut, Sparkles } from "lucide-react";
import { requireMember } from "@/lib/auth/session";
import { OnboardingForm } from "@/components/onboarding-form";
export const metadata: Metadata = { title: "Set up your workspace" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  const member = await requireMember({ onboarding: false });
  if (member.onboarded) redirect("/");
  const { status } = await searchParams;
  return <section className="panel onboarding-card"><div className="onboard-heading"><div><p className="eyebrow">PERSONALIZE YOUR SEARCH</p><h1>Welcome, {member.displayName}.</h1><p>Let’s set up your career workspace. You can refine your choices later.</p></div><form method="post" action="/api/auth/logout"><button type="submit" className="button button-secondary"><LogOut size={17}/> Sign out</button></form></div><div className="onboard-banner"><Sparkles size={20}/><div><strong>Make JobRadar work for you</strong><p>Your choices guide future job searches and CV-based analysis.</p></div></div>{status === "invalid" && <div className="auth-message error" role="alert">Select at least one role and work mode, and check your email and signature.</div>}{status === "save_failed" && <div className="auth-message error" role="alert">Your preferences could not be saved. Please try again.</div>}<OnboardingForm email={member.email}/></section>;
}
