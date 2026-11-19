"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Search, PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { motion } from "framer-motion";
import { BrandMark } from "@/components/brand";
import { CommandPalette } from "@/components/command-palette";
import { isCurrent, navigation } from "@/lib/navigation";

export function AppShell({ children, displayName }: { children: ReactNode; displayName: string }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const closeCommand = useCallback(() => setCommandOpen(false), []);
  const active = navigation.find(item => isCurrent(pathname, item.href)) ?? navigation[0];
  const initials = displayName.trim().split(/\s+/).map(part => part[0]).slice(0,2).join("").toUpperCase();
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setCommandOpen(open => !open); }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
  return <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} ${pathname==="/assistant"?"assistant-shell":""}`}>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <aside className="sidebar" aria-label="Desktop navigation">
      <Link href="/" className="brand-link" aria-label="JobRadar home"><BrandMark/><div className="brand-name"><strong>JobRadar<span className="brand-dot">.</span></strong></div></Link>
      <button type="button" className="sidebar-search" onClick={() => setCommandOpen(true)} aria-label="Open command palette"><Search size={18}/><span className="sidebar-copy">Quick search</span><kbd>Ctrl K</kbd></button>
      <nav className="sidebar-nav" aria-label="Main pages">
        {navigation.filter(i => i.href !== "/settings").map(item => <Link key={item.href} href={item.href} title={item.label} className={`nav-link ${isCurrent(pathname, item.href) ? "active" : ""}`} aria-current={isCurrent(pathname, item.href) ? "page" : undefined}><item.icon size={19}/><span className="sidebar-copy">{item.label}</span>{isCurrent(pathname, item.href) && <span className="nav-indicator"/>}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <Link href="/settings" title="Settings" className={`nav-link ${isCurrent(pathname, "/settings") ? "active" : ""}`} aria-current={isCurrent(pathname, "/settings") ? "page" : undefined}><Settings size={19}/><span className="sidebar-copy">Settings</span>{isCurrent(pathname, "/settings") && <span className="nav-indicator"/>}</Link>
      </div>
    </aside>
    <div className="workspace-main">
      <header className="topbar"><div className="breadcrumb"><button type="button" className="icon-button desktop-collapse" onClick={() => setCollapsed(v => !v)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>{collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}</button><Link className="mobile-brand" href="/" aria-label="JobRadar home"><BrandMark size={29}/></Link><strong>{active.label}</strong></div>
        <div className="topbar-actions"><button type="button" className="icon-button topbar-search" onClick={() => setCommandOpen(true)} aria-label="Search or navigate"><Search size={18}/></button><Link href="/settings" className="topbar-avatar" aria-label={`Settings for ${displayName}`}>{initials}</Link></div></header>
      <motion.main id="main-content" key={pathname} className="content" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .24 }} tabIndex={-1}>{children}</motion.main>
    </div>
    <nav className="bottom-nav" aria-label="Mobile navigation">{navigation.filter(i => i.href !== "/settings").map(item => <Link key={item.href} href={item.href} aria-current={isCurrent(pathname, item.href) ? "page" : undefined} className={isCurrent(pathname, item.href) ? "active" : ""}><item.icon size={21}/><span>{item.short}</span></Link>)}</nav>
    <CommandPalette open={commandOpen} onClose={closeCommand}/>
  </div>;
}
