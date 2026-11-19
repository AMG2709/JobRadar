"use client";
import { Search, ArrowUpRight, Command, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { navigation } from "@/lib/navigation";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const router = useRouter();
  const results = navigation.filter(item => `${item.label} ${item.keywords}`.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) { element.showModal(); input.current?.focus(); }
    if (!open && element.open) element.close();
  }, [open]);
  const close = () => { setQuery(""); setSelected(0); onClose(); };
  const navigate = (href: string) => { router.push(href); close(); };
  return <dialog ref={dialog} className="command-dialog" aria-label="Command palette" onClose={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="command-panel" onKeyDown={event => {
      if (event.key === "ArrowDown") { event.preventDefault(); setSelected(i => Math.min(i + 1, Math.max(results.length - 1, 0))); }
      if (event.key === "ArrowUp") { event.preventDefault(); setSelected(i => Math.max(i - 1, 0)); }
      if (event.key === "Enter" && event.target === input.current && results[selected]) { event.preventDefault(); navigate(results[selected].href); }
    }}>
      <div className="command-input-row"><Search size={21}/><input ref={input} aria-label="Search pages" placeholder="Jump to a page..." value={query} onChange={e => { setQuery(e.target.value); setSelected(0); }} autoComplete="off"/><button type="button" className="icon-button" onClick={close} aria-label="Close command palette"><X size={19}/></button></div>
      <div className="command-list"><p className="eyebrow px-3 py-2">Navigate</p>
        {results.length ? results.map((item, index) => <button key={item.href} type="button" className={`command-result ${index === selected ? "selected" : ""}`} onMouseEnter={() => setSelected(index)} onClick={() => navigate(item.href)}><item.icon size={19}/><span><strong>{item.label}</strong><small>{item.description}</small></span><ArrowUpRight className="ml-auto" size={16}/></button>) : <p className="command-empty">No pages match “{query}”.</p>}
      </div>
      <div className="command-footer"><span>↑ ↓ Navigate <span className="mx-2">·</span> Enter Open</span><span className="flex items-center gap-1"><Command size={13}/> K</span></div>
    </div>
  </dialog>;
}
