import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-warm)]" />}>
      <AuthForm />
    </Suspense>
  );
}