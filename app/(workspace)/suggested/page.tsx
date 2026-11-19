import type { Metadata } from "next";
import Link from "next/link";
import { Compass, ExternalLink, Globe2, MapPin, BriefcaseBusiness } from "lucide-react";
import { EmptyState, PageHeader, PreviewNotice, LinkButton } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
export const metadata: Metadata = { title: "Suggested jobs" };

const markets = [
  { name: "Egypt", label: "Priority market", query: "telecom RAN NOC incident management jobs Egypt", icon: MapPin },
  { name: "Gulf", label: "UAE & Saudi Arabia", query: "telecom network engineer NOC service assurance jobs UAE Saudi Arabia", icon: Globe2 },
  { name: "Europe & remote", label: "Check visa and location eligibility", query: "telecom network automation jobs Europe remote Egypt", icon: BriefcaseBusiness },
];

export default async function SuggestedPage() {
  await requireMember();
  return <><PageHeader eyebrow="DISCOVER OPPORTUNITIES" title="Suggested jobs" description="Start with your highest-priority markets and verify each posting."/>
    <PreviewNotice>Live automated suggestions are not enabled. These external searches are real starting points, not verified vacancies or AI-generated recommendations.</PreviewNotice>
    <div className="market-grid">{markets.map(market => <a href={`https://www.google.com/search?q=${encodeURIComponent(market.query)}`} key={market.name} target="_blank" rel="noopener noreferrer" className="market-card"><span className="action-icon"><market.icon size={23}/></span><div><h2>{market.name}</h2><p>{market.label}</p></div><ExternalLink size={16}/></a>)}</div>
    <section className="panel"><div className="panel-header"><div><h2>Recommendations</h2><p>Jobs you decide to investigate.</p></div><Compass size={20} className="text-accent"/></div><EmptyState variant="search" title="No recommendations saved" description="Check a live posting before applying. Never rely on an unverified listing."><LinkButton href="/jobs" variant="secondary">View job pool</LinkButton></EmptyState></section>
    <p className="small-print">Review each posting for eligibility, availability, requirements and contact details. <Link href="/jobs" className="inline-link">Open your job workspace.</Link></p></>;
}
