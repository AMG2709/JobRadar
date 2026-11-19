import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BrainCircuit, Files, ShieldCheck, Sparkles, BriefcaseBusiness, MessageCircle } from "lucide-react";
import { PageHeader, PreviewNotice, EmptyState } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
export const metadata: Metadata = { title: "AI Assistant" };
const examples = [
  { icon: BriefcaseBusiness, label: "How well do I match this role?", detail: "Compare a job posting with your CV.", href: "/jobs" },
  { icon: Files, label: "How can I improve my CV?", detail: "Review wording and supported keywords.", href: "/cvs" },
  { icon: BrainCircuit, label: "What should I focus on?", detail: "Set your career preferences and priorities.", href: "/settings" },
];
export default async function AssistantPage() {
  await requireMember();
  return <><PageHeader eyebrow="CAREER COPILOT" title="AI Assistant" description="Honest, practical guidance based on your actual experience."/>
    <PreviewNotice>AI chat is not connected in this layout preview. No messages, CV content or API requests are sent.</PreviewNotice>
    <section className="panel assistant-panel"><div className="panel-header"><div className="flex items-center gap-3"><span className="assistant-mark"><Sparkles size={24}/></span><div><h2>JobRadar Assistant</h2><p>Your personal career workspace</p></div></div><span className="small-badge">Preview</span></div>
      <EmptyState title="Let’s plan your next move" description="A conversation will be personalized to your CVs, career goals and application history after authentication." variant="chat"/>
      <div className="assistant-examples">{examples.map(item => <Link key={item.href} href={item.href} className="prompt-card"><item.icon size={19}/><strong>{item.label}</strong><span>{item.detail}</span><ArrowUpRight size={15} className="prompt-arrow"/></Link>)}</div>
      <div className="assistant-privacy"><ShieldCheck size={17}/><span>Evidence-based answers. No automatic emails. Changes require your confirmation.</span></div>
      <div className="panel-header assistant-composer"><MessageCircle size={19}/><p>Chat becomes available when your account and AI configuration are connected.</p></div>
    </section></>;
}
