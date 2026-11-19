"use client";
import { useState } from "react";
import { List, Columns3, Search, Filter, ArrowRight, BriefcaseBusiness } from "lucide-react";
import { EmptyState, PageHeader, PreviewNotice } from "@/components/ui";

const stages = ["Saved", "Applied", "Interview", "Offer", "Rejected", "No response"];

export function JobsWorkspace() {
  const [view, setView] = useState<"list" | "board">("list");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const filtered = query.trim().length > 0 || status !== "All statuses";
  return <>
    <PageHeader eyebrow="OPPORTUNITY LIBRARY" title="Jobs" description="One shared job pool. A clear path from saved to hired." action={<span className="count-chip"><BriefcaseBusiness size={17}/> 0 jobs</span>}/>
    <PreviewNotice>JobRadar has no imported records in this preview. Your authenticated job pool and application history will be connected in the next stages.</PreviewNotice>
    <div className="jobs-toolbar"><label className="search-field"><Search size={18}/><span className="sr-only">Search jobs</span><input value={query} onChange={e => setQuery(e.target.value)} type="search" placeholder="Search title or company"/></label><label className="filter-field"><Filter size={16}/><span className="sr-only">Filter application status</span><select value={status} onChange={e => setStatus(e.target.value)}><option>All statuses</option>{stages.map(s => <option key={s}>{s}</option>)}</select></label><div className="view-toggle" aria-label="Job layout"><button type="button" className={view === "list" ? "active" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}><List size={18}/><span>List</span></button><button type="button" className={view === "board" ? "active" : ""} aria-pressed={view === "board"} onClick={() => setView("board")}><Columns3 size={18}/><span>Board</span></button></div></div>
    {view === "list" ? <div className="jobs-grid"><section className="panel job-list"><div className="panel-header"><div><h2>{filtered ? "Search results" : "All opportunities"}</h2><p>0 records</p></div></div><EmptyState title={filtered ? "No matching jobs" : "No saved jobs yet"} description={filtered ? "Try different filters or clear your search." : "Your saved opportunities will appear in this list."}>{filtered && <button type="button" className="button button-secondary" onClick={() => { setQuery(""); setStatus("All statuses"); }}>Clear filters</button>}</EmptyState></section><section className="panel job-detail-preview"><EmptyState title="Select an opportunity" description="Open a job from the list to see its requirements, fit and application details." variant="search"><span className="muted-label"><ArrowRight size={15}/> Job details</span></EmptyState></section></div> : <div className="board-scroll" aria-label="Application status board">{stages.filter(s => status === "All statuses" || status === s).map((s, index) => <section key={s} className="board-column"><div className="board-column-title"><span className={`stage-dot stage-${index}`}/><h2>{s}</h2><span className="small-badge">0</span></div><div className="board-empty">{filtered ? "No matching records" : "No jobs in this stage"}</div></section>)}</div>}
  </>;
}
