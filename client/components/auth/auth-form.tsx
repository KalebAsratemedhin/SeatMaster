"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDispatch } from "react-redux";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { useRegisterMutation, useLoginMutation } from "@/lib/api/authApi";
import { setCredentials } from "@/lib/slices/authSlice";
import { AuthLayout } from "./auth-layout";

type Mode = "signin" | "signup";

const MIN_PASSWORD = 8;

const inputClass =
  "block h-12 w-full rounded-md border border-slate-300 bg-white px-4 text-[15px] text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] focus:border-[var(--brand-navy)] focus:outline-none focus:ring-[3px] focus:ring-[var(--brand-amber)]/20 aria-[invalid=true]:border-red-500";

function Field({
  label,
  hint,
  action,
  children,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-700">
          {label}
        </label>
        {action}
      </div>
      {children}
      {hint}
    </div>
  );
}

/** Navy-panel illustration that writes itself as the user fills in the form. */
function Aside({ mode, name, email }: { mode: Mode; name: string; email: string }) {
  if (mode === "signup") {
    return (
      <div key="signup" className="max-w-md">
        <h1 className="animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both motion-reduce:animate-none font-display text-4xl font-medium leading-[1.1] tracking-tight xl:text-5xl">
          There&rsquo;s a seat with
          <br />
          <em className="font-normal italic text-[#f59e0b]">your name</em> on it.
        </h1>
        <div className="animate-in fade-in slide-in-from-bottom-8 duration-500 fill-mode-both motion-reduce:animate-none delay-200 duration-700 mt-12 w-72 -rotate-2 transition-transform hover:rotate-0 bg-[var(--surface-warm)] px-7 pb-6 pt-5 text-center text-[var(--brand-navy)] shadow-[0_24px_40px_-20px_rgba(0,0,0,0.6)]">
          <div className="border-t border-dashed border-slate-300" aria-hidden />
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.25em] text-[var(--brand-amber)]">
            Table 1 &middot; Seat 1
          </p>
          <p className={`mt-1 truncate font-display text-2xl italic ${name ? "" : "text-slate-400"}`}>{name || "Your name"}</p>
        </div>
      </div>
    );
  }
  return (
    <div key="signin" className="max-w-md">
      <h1 className="animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both motion-reduce:animate-none font-display text-4xl font-medium leading-[1.1] tracking-tight xl:text-5xl">
        Welcome back.
        <br />
        <em className="font-normal italic text-[#f59e0b]">The room is ready.</em>
      </h1>
      <div className="animate-in fade-in slide-in-from-bottom-8 duration-500 fill-mode-both motion-reduce:animate-none delay-200 duration-700 mt-12 flex w-80 -rotate-2 transition-transform hover:rotate-0 bg-[var(--surface-warm)] text-[var(--brand-navy)] shadow-[0_24px_40px_-20px_rgba(0,0,0,0.6)]">
        <div className="min-w-0 flex-1 px-5 py-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">Admit one &middot; Host</p>
          <p className={`mt-2 truncate font-display text-lg ${email ? "" : "text-slate-400"}`}>{email || "you@example.com"}</p>
        </div>
        <div className="border-l border-dashed border-slate-300" aria-hidden />
        <div className="flex w-16 items-center justify-center">
          <span className="font-display text-2xl italic text-[var(--brand-amber)]">1</span>
        </div>
      </div>
    </div>
  );
}

export function AuthForm() {
  const router = useRouter();
  const dispatch = useDispatch();
  const searchParams = useSearchParams();
  const mode: Mode = searchParams.get("mode") === "signup" ? "signup" : "signin";
  const isSignup = mode === "signup";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = useId();

  const [register, { isLoading: isRegistering }] = useRegisterMutation();
  const [login, { isLoading: isLoggingIn }] = useLoginMutation();
  const isLoading = isRegistering || isLoggingIn;

  const redirect = searchParams.get("redirect");
  const isSafeRedirect = !!redirect && redirect.startsWith("/") && !redirect.startsWith("//");

  /** Link to the other mode, keeping any redirect target. */
  const switchHref = (() => {
    const params = new URLSearchParams();
    params.set("mode", isSignup ? "signin" : "signup");
    if (isSafeRedirect) params.set("redirect", redirect!);
    return `/auth?${params.toString()}`;
  })();

  const passwordLongEnough = password.length >= MIN_PASSWORD;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isSignup && !passwordLongEnough) {
      setError(`Your password needs at least ${MIN_PASSWORD} characters.`);
      return;
    }
    try {
      const res = isSignup
        ? await register({ email, password, first_name: firstName.trim(), last_name: lastName.trim() }).unwrap()
        : await login({ email, password }).unwrap();
      dispatch(setCredentials({ token: res.token, user: res.user }));
      router.replace(isSafeRedirect ? redirect! : "/dashboard");
    } catch (err: unknown) {
      const message =
        err && typeof err === "object" && "data" in err
          ? (err as { data?: { error?: string } }).data?.error
          : undefined;
      setError(message || "Something went wrong. Please try again.");
    }
  };

  const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");

  return (
    <AuthLayout aside={<Aside mode={mode} name={fullName} email={email.trim()} />}>
      <div key={mode} className="animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both motion-reduce:animate-none">
        <h2 className="font-display text-4xl font-medium tracking-tight text-[var(--brand-navy)]">
          {isSignup ? "Create your account" : "Sign in"}
        </h2>
        <p className="mt-3 text-[15px] text-slate-600">
          {isSignup ? "Already have an account? " : "New to SeatMaster? "}
          <Link
            href={switchHref}
            replace
            className="font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 transition-all hover:decoration-[3px]"
          >
            {isSignup ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </div>

      <form key={`form-${mode}`} onSubmit={handleSubmit} className="animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both motion-reduce:animate-none delay-100 mt-10 flex flex-col gap-5">
        {isSignup && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="First name" htmlFor={`${ids}-first`}>
              <input
                id={`${ids}-first`}
                autoComplete="given-name"
                autoFocus
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Last name" htmlFor={`${ids}-last`}>
              <input
                id={`${ids}-last`}
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
          </div>
        )}

        <Field label="Email" htmlFor={`${ids}-email`}>
          <input
            id={`${ids}-email`}
            type="email"
            autoComplete="email"
            autoFocus={!isSignup}
            inputMode="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            required
          />
        </Field>

        <Field
          label="Password"
          htmlFor={`${ids}-password`}
          action={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-xs font-semibold text-slate-500 transition-colors hover:text-[var(--brand-navy)]"
              aria-controls={`${ids}-password`}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          }
          hint={
            isSignup ? (
              <p
                id={`${ids}-password-hint`}
                className={`flex items-center gap-1.5 text-xs transition-colors ${
                  passwordLongEnough ? "text-[var(--brand-navy)]" : "text-slate-500"
                }`}
              >
                {passwordLongEnough && <Check className="size-3.5 text-[var(--brand-amber)]" aria-hidden />}
                At least {MIN_PASSWORD} characters
              </p>
            ) : null
          }
        >
          <input
            id={`${ids}-password`}
            type={showPassword ? "text" : "password"}
            autoComplete={isSignup ? "new-password" : "current-password"}
            minLength={isSignup ? MIN_PASSWORD : undefined}
            aria-describedby={isSignup ? `${ids}-password-hint` : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            required
          />
        </Field>

        {error && (
          <p role="alert" className="border-l-2 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="group mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-primary text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--brand-amber)]/30 disabled:opacity-70"
        >
          {isLoading ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {isSignup ? "Creating your account" : "Signing in"}
            </>
          ) : (
            <>
              {isSignup ? "Create account" : "Sign in"}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </>
          )}
        </button>
      </form>

      {isSignup && (
        <p className="mt-8 text-sm leading-relaxed text-slate-500">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="font-medium text-slate-700 underline underline-offset-2 hover:text-[var(--brand-navy)]">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-medium text-slate-700 underline underline-offset-2 hover:text-[var(--brand-navy)]">
            Privacy Policy
          </Link>
          .
        </p>
      )}
    </AuthLayout>
  );
}
