"use client";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section className="panel recovery"><span className="action-icon"><AlertTriangle size={25}/></span><h1>Something went wrong</h1><p>We couldn’t display this page. Try again or return to your workspace.</p><div className="flex flex-wrap justify-center gap-2"><button type="button" className="button button-primary" onClick={reset}><RefreshCw size={17}/> Try again</button><Link className="button button-secondary" href="/">Go home</Link></div></section>;
}
