"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>{action && <div className="page-action">{action}</div>}</div>;
}

export function LinkButton({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  return <Link href={href} className={`button button-${variant}`}>{children}<ArrowRight size={17}/></Link>;
}

export function EmptyIllustration({ variant = "jobs" }: { variant?: "jobs" | "cv" | "chat" | "search" }) {
  return <svg className="empty-illustration" width="144" height="108" viewBox="0 0 144 108" aria-hidden="true" fill="none">
    <ellipse cx="72" cy="91" rx="48" ry="8" fill="var(--accent-soft)"/>
    <circle cx="72" cy="48" r="39" stroke="var(--line)" strokeDasharray="3 5"/>
    <circle cx="72" cy="48" r="29" fill="var(--accent-soft)"/>
    {variant === "jobs" && <><rect x="42" y="33" width="60" height="43" rx="8" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="1.5"/><path d="M61 33v-5a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v5M42 48h60" stroke="var(--accent)" strokeWidth="1.5"/><rect x="67" y="44" width="10" height="10" rx="2" fill="var(--accent)"/></>}
    {variant === "cv" && <><path d="M55 21h24l13 13v41a5 5 0 0 1-5 5H55a5 5 0 0 1-5-5V26a5 5 0 0 1 5-5Z" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="1.5"/><path d="M79 21v13h13M60 43h22M60 51h22M60 59h15M60 67h18" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round"/></>}
    {variant === "chat" && <><rect x="40" y="26" width="64" height="48" rx="12" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="1.5"/><path d="m54 74-3 12 17-12M57 43h30M57 51h21" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round"/><path d="m88 52 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="var(--accent)"/></>}
    {variant === "search" && <><circle cx="66" cy="43" r="25" fill="var(--surface-elevated)" stroke="var(--accent)" strokeWidth="2"/><circle cx="66" cy="43" r="17" stroke="var(--accent)" strokeOpacity=".35"/><path d="m84 62 17 17" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round"/><path d="M66 33v20M56 43h20" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round"/></>}
    <circle cx="108" cy="22" r="3" fill="var(--accent)"/><path d="M29 48h8m-4-4v8M110 67h8m-4-4v8" stroke="var(--muted)" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>;
}

export function EmptyState({ title, description, variant, children }: { title: string; description: string; variant?: "jobs" | "cv" | "chat" | "search"; children?: ReactNode }) {
  return <div className="empty-state"><EmptyIllustration variant={variant}/><h3>{title}</h3><p>{description}</p>{children && <div className="empty-action">{children}</div>}</div>;
}

export function StatCard({ icon: Icon, label, value, detail, tone = "accent" }: { icon: LucideIcon; label: string; value: number | string; detail: string; tone?: "accent" | "green" | "blue" | "amber" }) {
  return <div className="stat-card"><div className="stat-top"><span className={`stat-icon tone-${tone}`}><Icon size={19}/></span><span>{label}</span></div><strong className="stat-number">{value}</strong><p>{detail}</p></div>;
}

export function ScoreRing({ score, label = "Fit score" }: { score: number | null; label?: string }) {
  const normalized = score === null ? 0 : Math.max(0, Math.min(score, 10));
  return <div className="score-ring" aria-label={score === null ? `${label}: not analyzed` : `${label}: ${normalized} out of 10`}>
    <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="33" stroke="var(--line)" strokeWidth="5" fill="none"/><motion.circle cx="40" cy="40" r="33" stroke="var(--accent)" strokeWidth="5" fill="none" strokeLinecap="round" transform="rotate(-90 40 40)" pathLength={Math.max(normalized / 10, .001)} initial={{ pathLength: 0 }} animate={{ pathLength: normalized / 10 }} transition={{ duration: .65 }}/></svg>
    <span><strong>{score === null ? "—" : normalized.toFixed(1)}</strong><small>/10</small></span>
  </div>;
}

export function PreviewNotice({ children }: { children: ReactNode }) {
  return <div className="preview-notice"><span className="online-dot"/><div><strong>Workspace preview</strong><p>{children}</p></div></div>;
}
