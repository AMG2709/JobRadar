"use client";
import { Moon, Sun, Monitor, LogOut, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { useToast } from "@/components/providers";
import { PageHeader } from "@/components/ui";

const subscribe = () => () => {};
const options = [{ value: "system", title: "System", detail: "Match this device", icon: Monitor }, { value: "dark", title: "Dark", detail: "Focus after hours", icon: Moon }, { value: "light", title: "Light", detail: "Bright and clear", icon: Sun }];

export function SettingsWorkspace({ displayName, email }: { displayName: string; email: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const toast = useToast();
  return <><PageHeader eyebrow="YOUR WORKSPACE" title="Settings" description=""/>
    <section className="panel settings-section"><div className="panel-header"><div><h2>Signed-in account</h2><p>Your verified private account.</p></div><UserRound size={20} className="text-accent"/></div><div className="account-row"><span className="action-icon"><UserRound size={21}/></span><div><strong>{displayName}</strong><p>{email}</p></div><form method="post" action="/api/auth/logout"><button className="button button-secondary" type="submit"><LogOut size={17}/> Sign out</button></form></div></section>
    <section className="panel settings-section"><div className="panel-header"><div><h2>Appearance</h2><p>Choose how JobRadar looks on this device.</p></div><Sun size={20} className="text-accent"/></div><div className="theme-options" aria-label="Appearance setting">{options.map(option => <button type="button" key={option.value} className={`theme-option ${mounted && theme === option.value ? "active" : ""}`} aria-pressed={mounted && theme === option.value} onClick={() => { setTheme(option.value); toast(`${option.title} appearance selected`); }}><span className={`theme-swatch swatch-${option.value}`}><span/><span/><span/><option.icon size={24}/></span><strong>{option.title}</strong><small>{option.detail}</small><span className="theme-radio"/></button>)}</div></section>
    <details className="compact-details"><summary>Privacy & AI</summary><p>Your account, CV and chats are private. AI requests use Gemini; avoid confidential information. JobRadar does not automatically submit applications.</p></details>
  </>;
}
