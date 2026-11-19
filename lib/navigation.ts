import { LayoutDashboard, BriefcaseBusiness, Sparkles, Files, Compass, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; short: string; icon: LucideIcon; description: string; keywords: string };
export const navigation: NavItem[] = [
  { href: "/", label: "Overview", short: "Home", icon: LayoutDashboard, description: "Your career at a glance", keywords: "dashboard home stats" },
  { href: "/jobs", label: "Jobs", short: "Jobs", icon: BriefcaseBusiness, description: "Browse your shared job pool", keywords: "applications tracking pipeline kanban" },
  { href: "/assistant", label: "AI Assistant", short: "AI", icon: Sparkles, description: "Your career copilot", keywords: "chat ask ai" },
  { href: "/cvs", label: "CV & ATS", short: "CVs", icon: Files, description: "Manage CVs and ATS reviews", keywords: "resume documents upload" },
  { href: "/suggested", label: "Suggested jobs", short: "Explore", icon: Compass, description: "Explore new opportunities", keywords: "search discovery find suggested jobs" },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings, description: "Appearance and preferences", keywords: "settings theme dark light privacy" },
];
export const isCurrent = (path: string, href: string) => href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
