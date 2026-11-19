import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="auth-layout"><header className="auth-top"><Link href="/login" className="brand-link"><BrandMark size={38}/><span className="brand-name"><strong>JobRadar<span className="brand-dot">.</span></strong><small>CAREER INTELLIGENCE</small></span></Link><span className="count-chip"><ShieldCheck size={16}/> Invite only</span></header><main className="auth-main">{children}</main><footer className="auth-footer"><ShieldCheck size={15}/> A private, two-member career workspace</footer></div>;
}
