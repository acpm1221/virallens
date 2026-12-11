"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

interface AuthGuardProps {
  mode: "protected" | "guest-only";
  children: React.ReactNode;
}

export function AuthGuard({ mode, children }: AuthGuardProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    if (mode === "protected" && !user) {
      router.replace("/login");
    } else if (mode === "guest-only" && user) {
      router.replace("/chat");
    }
  }, [isLoading, mode, router, user]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-hidden="true" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  if (mode === "protected" && !user) return null;
  if (mode === "guest-only" && user) return null;

  return <>{children}</>;
}
