"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";
import { authService } from "@/services/auth.service";

const isGmailAddress = (email: string): boolean => {
  const normalized = email.trim().toLowerCase();
  return (
    normalized.endsWith("@gmail.com") || normalized.endsWith("@googlemail.com")
  );
};

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signup, verifySignupOtp } = useAuth();

  const oauthError = searchParams.get("error");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const validateSignup = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      errors.name = "Full name must be at least 2 characters long.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (password.length < 8) {
      errors.password = "Password must be at least 8 characters long.";
    } else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password =
        "Password must include at least one letter and one number.";
    }

    if (!confirmPassword) {
      errors.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleApiError = (error: unknown, fallbackMessage: string) => {
    if (error instanceof ApiError) {
      setFormError(error.message);
      if (error.retryAfterSeconds) {
        setCooldown(error.retryAfterSeconds);
      }
      if (error.errors?.length) {
        const nextErrors: Record<string, string> = {};
        error.errors.forEach((item) => {
          nextErrors[item.field] = item.message;
        });
        setFieldErrors(nextErrors);
      }
      return;
    }
    setFormError(fallbackMessage);
  };

  const handleSignupSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setNotice(null);
    if (!validateSignup()) return;

    setIsSubmitting(true);
    try {
      const res = await signup({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });

      const resolvedEmail = res.email ?? email.trim().toLowerCase();
      setCooldown(res.resendCooldownSeconds ?? 60);
      setNotice(
        res.message ||
          `Enter the 6-digit verification OTP sent to ${resolvedEmail}.`
      );
      setPendingEmail(resolvedEmail);
    } catch (error) {
      handleApiError(
        error,
        "Unable to create account right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtpSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting || !pendingEmail) return;

    setFormError(null);
    setNotice(null);

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setFieldErrors({ otp: "Please enter the 6-digit verification code." });
      return;
    }
    setFieldErrors({});

    setIsSubmitting(true);
    try {
      await verifySignupOtp({
        email: pendingEmail,
        otp: cleanOtp,
      });
      router.replace("/chat");
    } catch (error) {
      handleApiError(error, "Invalid or expired verification code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (isSubmitting || cooldown > 0 || !pendingEmail) return;
    setFormError(null);
    setNotice(null);
    setIsSubmitting(true);

    try {
      const res = await authService.resendSignupOtp({ email: pendingEmail });
      setCooldown(res.resendCooldownSeconds ?? 60);
      setNotice(res.message || "A new verification code has been sent.");
    } catch (error) {
      handleApiError(error, "Unable to resend OTP right now.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = formError ?? oauthError;

  if (pendingEmail) {
    return (
      <form onSubmit={handleVerifyOtpSubmit} className="space-y-4" noValidate>
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-sm text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-400"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Verify your email OTP</p>
            <p className="mt-0.5 text-xs text-indigo-800 dark:text-indigo-300">
              {notice ||
                `We sent a 6-digit code to ${pendingEmail}. Enter it below to activate your account.`}
            </p>
          </div>
        </div>

        {displayError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
          >
            {displayError}
          </div>
        )}

        <Input
          label="6-digit OTP"
          name="otp"
          type="text"
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          value={otp}
          onChange={(e) =>
            setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
          }
          error={fieldErrors.otp}
          disabled={isSubmitting}
          required
        />

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Expires in 5 minutes</span>
          <button
            type="button"
            onClick={handleResendOtp}
            disabled={cooldown > 0 || isSubmitting}
            className="font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:text-slate-400 dark:text-indigo-400 dark:hover:text-indigo-300 dark:disabled:text-slate-600"
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
          </button>
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          {isSubmitting ? "Verifying OTP..." : "Verify OTP & Activate Account"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      {displayError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {displayError}
        </div>
      )}

      <GoogleAuthButton mode="signup" disabled={isSubmitting} />

      <div className="relative flex items-center py-0.5">
        <div className="grow border-t border-slate-200 dark:border-slate-800" />
        <span className="mx-3 shrink text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          or register with email & password
        </span>
        <div className="grow border-t border-slate-200 dark:border-slate-800" />
      </div>

      <form onSubmit={handleSignupSubmit} className="space-y-4" noValidate>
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

        <div className="space-y-1.5">
          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            disabled={isSubmitting}
            required
          />
          {isGmailAddress(email) && (
            <p className="text-xs text-indigo-700 dark:text-indigo-400">
              Gmail detected — you can use{" "}
              <strong>Sign up with Google</strong> above for one-click signup,
              or continue with Password + Email OTP below.
            </p>
          )}
        </div>

        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Minimum 8 chars (letter + number)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          disabled={isSubmitting}
          required
        />

        <Input
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
          disabled={isSubmitting}
          required
        />

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          {isSubmitting ? "Creating account..." : "Sign Up & Send OTP"}
        </Button>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
