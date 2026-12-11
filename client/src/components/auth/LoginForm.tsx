"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";

export function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmed = identifier.trim();

    if (!trimmed) {
      errors.identifier = "Email or mobile number is required.";
    } else if (trimmed.includes("@")) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        errors.identifier = "Please enter a valid email address.";
      }
    } else {
      const normalizedPhone = trimmed.replace(/[\s\-().]/g, "");
      if (!/^\+?[1-9]\d{9,14}$/.test(normalizedPhone)) {
        errors.identifier =
          "Please enter a valid email address or mobile number (10 to 15 digits).";
      }
    }

    if (!password) {
      errors.password = "Password is required.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password });
      router.replace("/chat");
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message);
        if (error.errors?.length) {
          const nextErrors: Record<string, string> = {};
          error.errors.forEach((item) => {
            nextErrors[item.field] = item.message;
          });
          setFieldErrors(nextErrors);
        }
      } else {
        setFormError("Unable to log in right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          {formError}
        </div>
      )}

      <Input
        label="Email or mobile number"
        name="identifier"
        type="text"
        autoComplete="username"
        placeholder="you@example.com or +919876543210"
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
        error={
          fieldErrors.identifier ?? fieldErrors.email ?? fieldErrors.phoneNumber
        }
        disabled={isSubmitting}
        required
      />

      <Input
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="Enter your password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
        disabled={isSubmitting}
        required
      />

      <Button
        type="submit"
        className="w-full"
        size="lg"
        isLoading={isSubmitting}
      >
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>

      <p className="text-center text-sm text-slate-600">
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className="font-medium text-indigo-600 hover:text-indigo-700"
        >
          Create one
        </Link>
      </p>
    </form>
  );
}
