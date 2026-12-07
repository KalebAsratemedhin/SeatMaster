"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import type { RootState } from "@/lib/store";
import { PAGE_CONTAINER, PageHeader } from "@/components/layout/page-header";
import { ProfileSection } from "@/components/settings/profile-section";
import { PasswordSection } from "@/components/settings/password-section";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "password", label: "Password" },
  { id: "delete", label: "Delete account" },
];

export default function SettingsPage() {
  const router = useRouter();
  const token = useSelector((s: RootState) => s.auth.token);

  useEffect(() => {
    if (!token) router.replace("/auth?mode=signin");
  }, [token, router]);

  if (!token) return null;

  return (
    <div className={PAGE_CONTAINER}>
      <PageHeader title="Settings" description="Your profile, sign-in and account." />

      <nav aria-label="Settings sections" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-b border-slate-200 pb-3 text-sm dark:border-slate-800">
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="font-medium text-slate-500 transition-colors hover:text-[var(--brand-navy)] dark:hover:text-white"
          >
            {s.label}
          </a>
        ))}
      </nav>

      <div className="mt-8">
        <ProfileSection />
        <PasswordSection />
        <DeleteAccountSection />
      </div>
    </div>
  );
}
