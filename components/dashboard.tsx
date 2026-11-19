"use client";
import Link from "next/link";
import { Bookmark, Send, CalendarDays, Target, ArrowRight, Sparkles, FileText, Compass } from "lucide-react";
import { StatCard } from "@/components/ui";
import type { JobSummary } from "@/lib/job-schema";

const actions=[{href:"/suggested",icon:Compass,label:"Find jobs",detail:"Discover matching opportunities"},{href:"/cvs",icon:FileText,label:"Improve CV",detail:"Review and tailor your CV"},{href:"/assistant",icon:Sparkles,label:"Ask AI",detail:"Get help with anything"}];
export function Dashboard({displayName,owner,jobs,unavailable}:{displayName:string;owner:string;jobs:JobSummary[];unavailable:boolean}){
 const personal=(j:JobSummary)=>j.statuses.find(s=>s.owner_id===owner);
 return <div className="dashboard-clean">
  <div className="page-heading"><div><h1>Hi, {displayName}.</h1><p className="page-description">Your career at a glance.</p></div></div>
  <section className="stats-grid" aria-label="Application statistics">
   <StatCard icon={Bookmark} label="Saved" value={unavailable?"—":jobs.length} detail=""/>
   <StatCard icon={Send} label="Applied" value={unavailable?"—":jobs.filter(j=>personal(j)?.applied_at).length} detail="" tone="blue"/>
   <StatCard icon={CalendarDays} label="Interviews" value={unavailable?"—":jobs.filter(j=>personal(j)?.status==="interview").length} detail="" tone="amber"/>
   <StatCard icon={Target} label="Strong matches" value={unavailable?"—":jobs.filter(j=>j.score!==null&&j.score>=8&&j.verdict!=="skip").length} detail="" tone="green"/>
  </section>
  <section aria-label="Quick actions" className="quick-actions">{actions.map(a=><Link key={a.href} href={a.href} className="quick-action"><span className="action-icon"><a.icon size={21}/></span><div><strong>{a.label}</strong><small>{a.detail}</small></div><ArrowRight size={16}/></Link>)}</section>
  <section className="panel"><div className="panel-header"><h2>Recent jobs</h2><Link className="text-link" href="/jobs">View all <ArrowRight size={15}/></Link></div><div className="recent-list">{unavailable?<p className="cv-error">Could not load jobs.</p>:jobs.length?jobs.slice(0,5).map(j=><Link className="recent-row" key={j.id} href={`/jobs?job=${encodeURIComponent(j.id)}`}><div><strong>{j.title}</strong><small>{[j.company,j.location||j.country].filter(Boolean).join(" · ")||"Details not disclosed"}</small></div><span className="small-badge">{j.score===null?"—":`${j.score}/10`}</span><ArrowRight size={16}/></Link>):<div className="simple-empty"><p>No saved jobs yet.</p><Link className="button button-secondary" href="/suggested">Find jobs</Link></div>}</div></section>
 </div>;
}
