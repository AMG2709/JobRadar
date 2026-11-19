import { Dashboard } from "@/components/dashboard";
import { requireMember } from "@/lib/auth/session";
export default async function HomePage() { const member = await requireMember(); return <Dashboard displayName={member.displayName}/>; }
