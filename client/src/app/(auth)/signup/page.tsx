import React, { Suspense } from "react";
import { AuthGuard } from "@/components/auth/AuthGuard";
import { SignupForm } from "@/components/auth/SignupForm";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function SignupPage() {
  return (
    <AuthGuard mode="guest-only">
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center">
            <div className="mb-4 flex justify-center">
              <BrandLogo href="/" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Create your ViralLens account
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Sign up with Google or verify via Password + OTP
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-slate-100" />}>
              <SignupForm />
            </Suspense>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
