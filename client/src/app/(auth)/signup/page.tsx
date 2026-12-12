import React, { Suspense } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { SignupForm } from "@/components/auth/SignupForm";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function SignupPage() {
  return (
    <AuthGuard mode="guest-only">
      <div className="bg-aurora relative flex min-h-[100dvh] flex-col items-center justify-center bg-slate-50 px-4 py-8 sm:py-12 dark:bg-slate-950">
        <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <BrandLogo href="/" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              Create your account
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Sign up with Google or verify via Password + OTP
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-xl shadow-slate-900/5 backdrop-blur sm:p-8 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-black/30">
            <Suspense
              fallback={
                <div className="h-64 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              }
            >
              <SignupForm />
            </Suspense>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
