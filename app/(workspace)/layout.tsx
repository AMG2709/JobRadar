import { AppShell } from "@/components/app-shell";
import { requireMember } from "@/lib/auth/session";
export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  return <AppShell displayName={member.displayName}>{children}</AppShell>;
}
