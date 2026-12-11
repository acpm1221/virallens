"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";

export function SignupForm() {
  const router = useRouter();
  const { signup, login } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const normalizedPhone = phoneNumber.trim().replace(/[\s\-().]/g, "");

    if (trimmedName.length < 2) {
      errors.name = "Name must be at least 2 characters long.";
    }

    if (!trimmedEmail && !normalizedPhone) {
      errors.email = "Provide an email address or a mobile number.";
      errors.phoneNumber = "Provide a mobile number or an email address.";
    } else {
      if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        errors.email = "Please enter a valid email address.";
      }
      if (normalizedPhone && !/^\+?[1-9]\d{9,14}$/.test(normalizedPhone)) {
        errors.phoneNumber =
          "Please enter a valid mobile number (10 to 15 digits, optional +).";
      }
    }

    if (password.length < 8) {
      errors.password = "Password must be at least 8 characters long.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    if (!validate()) return;

    const trimmedEmail = email.trim();
    const trimmedPhone = phoneNumber.trim();

    setIsSubmitting(true);
    try {
      await signup({
        name: name.trim(),
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        ...(trimmedPhone ? { phoneNumber: trimmedPhone } : {}),
        password,
      });
      await login({
        identifier: trimmedEmail || trimmedPhone,
        password,
      });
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
        setFormError("Unable to create account right now. Please try again.");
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
        label="Full name"
        name="name"
        type="text"
        autoComplete="name"
        placeholder="Anmol Kumar"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fieldErrors.name}
        disabled={isSubmitting}
        required
      />

      <Input
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com (optional if using mobile)"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
        disabled={isSubmitting}
      />

      <div className="space-y-1">
        <Input
          label="Mobile number"
          name="phoneNumber"
          type="tel"
          autoComplete="tel"
          placeholder="+919876543210 (optional if using email)"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          error={fieldErrors.phoneNumber}
          disabled={isSubmitting}
        />
        <p className="text-xs text-slate-500">
          Enter an email address, a mobile number, or both.
        </p>
      </div>

      <Input
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Minimum 8 characters"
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
        {isSubmitting ? "Creating account..." : "Create account"}
      </Button>

      <p className="text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-medium text-indigo-600 hover:text-indigo-700"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
