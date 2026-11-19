"use client";
import Link from "next/link";
import { Bookmark, Send, CalendarDays, Target, ArrowUpRight, ArrowRight, Sparkles, FileText, Compass, Globe2, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { EmptyState, LinkButton, StatCard } from "@/components/ui";
import type { JobSummary } from "@/lib/job-schema";

function RadarArt() {
  return <svg className="radar-art" viewBox="0 0 360 280" aria-hidden="true" fill="none">
    <defs><radialGradient id="radarGlow"><stop stopColor="#a38aff" stopOpacity=".25"/><stop offset="1" stopColor="#7b6ee5" stopOpacity="0"/></radialGradient><linearGradient id="radarBeam" x1="1" y1="1" x2="0" y2="0"><stop stopColor="#b1a1ff" stopOpacity=".04"/><stop offset="1" stopColor="#b1a1ff" stopOpacity=".42"/></linearGradient></defs>
    <circle cx="205" cy="140" r="135" fill="url(#radarGlow)"/>
    {[38, 67, 96, 124].map(r => <circle key={r} cx="205" cy="140" r={r} stroke="#c0b4ff" strokeOpacity=".22" strokeWidth="1"/>)}
    <path d="M205 16v248M81 140h248M117 52l176 176M117 228 293 52" stroke="#c0b4ff" strokeOpacity=".14" strokeDasharray="4 5"/>
    <path d="M205 140 295 54a124 124 0 0 1 34 86Z" fill="url(#radarBeam)"/>
    <path d="M205 140 295 54" stroke="#dbd1ff" strokeWidth="1.5" strokeOpacity=".9"/>
    <circle cx="205" cy="140" r="4" fill="#fff"/><circle cx="205" cy="140" r="9" stroke="#e5ddff" strokeOpacity=".5"/>
    <circle cx="270" cy="84" r="5" fill="#b0ffe0"/><circle cx="270" cy="84" r="10" stroke="#b0ffe0" strokeOpacity=".5"/><circle cx="156" cy="189" r="3" fill="#bfb3ff"/><circle cx="230" cy="202" r="3" fill="#bfb3ff"/><circle cx="153" cy="76" r="2.5" fill="#e3d9ff"/>
    <rect x="272" y="94" width="48" height="20" rx="6" fill="#242241" stroke="#8e80da" strokeOpacity=".5"/><text x="296" y="107" fill="#e5dfff" fontSize="9" fontFamily="monospace" textAnchor="middle">MATCH</text>
  </svg>;
}

const actions = [
  { href: "/cvs", icon: FileText, label: "Build your profile", description: "Your CV is the source of truth.", step: "01" },
  { href: "/jobs", icon: Compass, label: "Organize opportunities", description: "One shared pool, your own pipeline.", step: "02" },
  { href: "/assistant", icon: Sparkles, label: "Work with your AI", description: "Get clear, evidence-based guidance.", step: "03" },
];

export function Dashboard({ displayName,owner,jobs,unavailable }: { displayName: string;owner:string;jobs:JobSummary[];unavailable:boolean }) {
  const personal=(j:JobSummary)=>j.statuses.find(s=>s.owner_id===owner);
  return <>
    <div className="page-heading dashboard-heading"><div><p className="eyebrow">YOUR CAREER WORKSPACE</p><h1>Welcome, {displayName}<span className="heading-dot">.</span></h1><p className="page-description">Stay focused on the opportunities that matter.</p></div><LinkButton href="/suggested" variant="secondary"><Compass size={18}/> Explore jobs</LinkButton></div>
    <motion.section className="hero" initial={{ opacity: 0, scale: .99 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .35 }}>
      <RadarArt/><div className="hero-content"><div className="hero-pill"><Sparkles size={14}/> YOUR INTELLIGENT JOB SEARCH</div><h2>Make your next<br/>move <span>count.</span></h2><p>A focused workspace for telecom careers. Find the right roles, assess your fit, and stay in control of every application.</p><Link href="/assistant" className="hero-button"><Sparkles size={18}/> Meet your assistant <ArrowRight size={17}/></Link></div>
      <div className="hero-corner"><span className="online-dot"/>  EGYPT FIRST <Globe2 size={14}/></div>
    </motion.section>
    <section aria-label="Application statistics" className="stats-grid">
      <StatCard icon={Bookmark} label="Saved jobs" value={unavailable?"—":jobs.length} detail="Shared opportunities"/>
      <StatCard icon={Send} label="Applied" value={unavailable?"—":jobs.filter(j=>personal(j)?.applied_at).length} detail="Your applications" tone="blue"/>
      <StatCard icon={CalendarDays} label="Interviews" value={unavailable?"—":jobs.filter(j=>personal(j)?.status==="interview").length} detail="Upcoming next steps" tone="amber"/>
      <StatCard icon={Target} label="Strong matches" value={unavailable?"—":jobs.filter(j=>j.score!==null&&j.score>=8&&j.verdict!=="skip").length} detail="CV-based fit" tone="green"/>
    </section>
    <div className="dashboard-grid">
      <section className="panel recent-panel"><div className="panel-header"><div><h2>Recent opportunities</h2><p>The latest jobs in your workspace.</p></div><Link className="text-link" href="/jobs">View jobs <ArrowUpRight size={15}/></Link></div><div className="panel-body">{unavailable?<p className="cv-error">Could not retrieve recent jobs. Refresh and try again.</p>:jobs.length?<div className="job-cards">{jobs.slice(0,5).map(j=><Link href="/jobs" key={j.id} className="job-card"><div className="job-card-top"><small>{j.company||"Company not disclosed"}</small><span className="small-badge">{j.score===null?"Unrated":`${j.score}/10`}</span></div><strong>{j.title}</strong><small>{j.location||j.country||"Location not stated"}</small></Link>)}</div>:<EmptyState title="A fresh start" description="Add your first opportunity to the shared jobs pool."><LinkButton href="/jobs" variant="secondary">Open job pool</LinkButton></EmptyState>}</div></section>
      <section className="panel actions-panel"><div className="panel-header"><div><h2>Your next steps</h2><p>Build your search, one step at a time.</p></div><span className="small-badge">3 steps</span></div><div className="action-list">{actions.map(action => <Link className="next-action" key={action.href} href={action.href}><span className="action-icon"><action.icon size={20}/></span><span className="next-action-text"><small>STEP {action.step}</small><strong>{action.label}</strong><p>{action.description}</p></span><ArrowUpRight size={16}/></Link>)}</div><div className="privacy-strip"><ShieldCheck size={17}/><p>Designed for private, evidence-based career decisions.</p></div></section>
    </div>
  </>;
}
