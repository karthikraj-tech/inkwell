import { redirect } from "next/navigation";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { SiteHeader } from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function NewPostPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <MarkdownEditor mode="create" />
      </main>
    </div>
  );
}
