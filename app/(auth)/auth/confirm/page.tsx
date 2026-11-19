import type { Metadata } from "next";
import Link from "next/link";
import { LockKeyhole, ChevronLeft } from "lucide-react";
import { ConfirmForm } from "@/components/auth-forms";
export const metadata: Metadata = { title: "Confirm sign in" };
export default function ConfirmPage() {
  return <section className="panel auth-card confirm-card"><div className="assistant-mark"><LockKeyhole size={25}/></div><p className="eyebrow">SECURE SIGN IN</p><h1>Confirm your sign in</h1><p className="auth-description">Continue to your private workspace. This action uses your one-time email link.</p><ConfirmForm/><Link href="/login" className="text-link"><ChevronLeft size={16}/> Back to sign in</Link></section>;
}
