import { SiteHeaderClient } from "@/components/SiteHeaderClient";
import type { AuthenticatedUser } from "@/lib/security";

export function SiteHeader({ user }: { user: AuthenticatedUser | null }) {
  return (
    <SiteHeaderClient
      user={user ? { name: user.name, role: user.role } : null}
    />
  );
}
