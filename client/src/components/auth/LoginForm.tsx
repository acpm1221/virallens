"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

export function LoginForm() {
  const searchParams = useSearchParams();
  const oauthError = searchParams.get("error");

  return (
    <div className="space-y-5">
      {oauthError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {oauthError}
        </div>
      )}

      <GoogleAuthButton mode="login" />

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className="font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
        >
          Create one
        </Link>
      </p>
    </div>
  );
}
