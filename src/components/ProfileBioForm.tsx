"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useToast } from "@/components/Toast";
import { authClient } from "@/lib/auth-client";

interface ProfileBioFormProps {
  initialBio: string;
}

export function ProfileBioForm({ initialBio }: ProfileBioFormProps) {
  const router = useRouter();
  const toast = useToast();
  const [bio, setBio] = useState(initialBio);
  const [saving, setSaving] = useState(false);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await authClient.updateUser({
        bio: bio.trim(),
      } as { name?: string; bio?: string });
      if (result.error) {
        toast.error(result.error.message ?? "Could not update bio.");
        return;
      }
      toast.success("Profile bio updated.");
      router.refresh();
    } catch {
      toast.error("Network error while updating bio.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
    >
      <label
        htmlFor="profile-bio"
        className="block text-xs font-semibold uppercase tracking-wide text-stone-600 dark:text-stone-400"
      >
        Public author bio
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="profile-bio"
          type="text"
          maxLength={300}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Tell readers a bit about yourself (max 300 chars)"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save bio"}
        </button>
      </div>
    </form>
  );
}
