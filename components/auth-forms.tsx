"use client";
import { useState, useSyncExternalStore } from "react";
import { ArrowRight, Mail, LoaderCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";

export function LoginForm({ configured }: { configured: boolean }) {
  const [busy, setBusy] = useState(false);
  return <form method="post" action="/api/auth/login" className="auth-form" onSubmit={() => setBusy(true)}>
    <label htmlFor="email">Your work or personal email</label>
    <div className="auth-input"><Mail size={19}/><input id="email" name="email" type="email" autoComplete="email" inputMode="email" maxLength={320} placeholder="name@example.com" required disabled={!configured}/></div>
    <button className="button button-primary auth-submit" type="submit" disabled={!configured || busy}>{busy ? <><LoaderCircle className="spin" size={19}/> Requesting link…</> : <>Send sign-in link <ArrowRight size={19}/></>}</button>
  </form>;
}

const readToken = () => new URLSearchParams(window.location.hash.slice(1)).get("token_hash") ?? "";
const subscribeHash = (fn: () => void) => { window.addEventListener("hashchange", fn); return () => window.removeEventListener("hashchange", fn); };
const subscribeMounted = () => () => {};

export function ConfirmForm() {
  // The token lives in the URL fragment, never a server query string or log.
  // GET merely displays a page. Only a real user POST consumes the link.
  const mounted = useSyncExternalStore(subscribeMounted, () => true, () => false);
  const token = useSyncExternalStore(subscribeHash, readToken, () => "");
  const [busy, setBusy] = useState(false);
  if (!mounted) return <p className="auth-message">Reading your secure link…</p>;
  if (!/^[A-Za-z0-9_-]{20,512}$/.test(token)) return <div className="auth-message"><p>This sign-in link is missing or incomplete. Request a new one.</p><Link className="button button-primary auth-submit" href="/login">Request another link <ArrowRight size={18}/></Link></div>;
  return <form method="post" action="/api/auth/confirm" className="auth-form" onSubmit={() => setBusy(true)}><input type="hidden" name="token_hash" value={token}/><button type="submit" className="button button-primary auth-submit" disabled={busy}>{busy ? <><LoaderCircle className="spin" size={19}/> Signing in…</> : <><ShieldCheck size={19}/> Confirm sign in <ArrowRight size={18}/></>}</button></form>;
}
