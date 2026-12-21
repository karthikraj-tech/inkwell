import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { SiteHeader } from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  return (
    <div>
      <SiteHeader user={null} />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <AuthForm mode="register" />
      </main>
    </div>
  );
}
