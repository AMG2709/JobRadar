import type { Metadata } from "next";
import { FileCheck2, LockKeyhole, FileText } from "lucide-react";
import { EmptyState, PageHeader, PreviewNotice, ScoreRing } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
export const metadata: Metadata = { title: "CV & ATS" };
export default async function CvPage() {
  await requireMember();
  return <><PageHeader eyebrow="YOUR PROFESSIONAL PROFILE" title="CV & ATS" description="Your actual experience, organized for the right opportunities." action={<span className="count-chip"><LockKeyhole size={16}/> Private</span>}/><PreviewNotice>CV upload and private storage will be connected after sign-in. This preview does not collect files.</PreviewNotice>
  <div className="dashboard-grid"><section className="panel"><div className="panel-header"><div><h2>Your CVs</h2><p>PDF documents, up to 5 MB each.</p></div><span className="small-badge">0 files</span></div><EmptyState variant="cv" title="Your CV library is empty" description="Your documents and extracted professional facts will be available here."/></section><section className="panel"><div className="panel-header"><div><h2>ATS readiness</h2><p>Evidence-based CV review.</p></div><FileCheck2 size={21} className="text-accent"/></div><div className="ats-preview"><ScoreRing score={null} label="ATS score"/><div><h3>No review yet</h3><p>Scores appear only after a CV has been reviewed.</p></div></div><div className="feature-list"><p><FileText size={17}/> Supported keywords and wording</p><p><FileCheck2 size={17}/> Prioritized text-only edits</p><p><LockKeyhole size={17}/> Original formatting stays unchanged</p></div></section></div></>;
}
