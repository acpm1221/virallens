"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api-client";
import { authService } from "@/services/auth.service";

type AuthMethod = "password" | "otp";

const isGmailAddress = (email: string): boolean => {
  const normalized = email.trim().toLowerCase();
  return (
    normalized.endsWith("@gmail.com") || normalized.endsWith("@googlemail.com")
  );
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, loginWithOtp } = useAuth();

  const oauthError = searchParams.get("error");

  const [method, setMethod] = useState<AuthMethod>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");

  const [otpSent, setOtpSent] = useState(false);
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

  const switchMethod = (next: AuthMethod) => {
    setMethod(next);
    setOtpSent(false);
    setOtp("");
    setFieldErrors({});
    setFormError(null);
    setNotice(null);
  };

  const validateEmail = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }
    return errors;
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

  const handleRequestOtp = async () => {
    if (isSubmitting || cooldown > 0) return;
    setFormError(null);
    setNotice(null);

    const errors = validateEmail();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const res = await authService.requestLoginOtp({ email: email.trim() });
      setOtpSent(true);
      setCooldown(res.resendCooldownSeconds ?? 60);
      setNotice(
        res.message ||
          "If a verified account matches this email, a 6-digit login code has been sent."
      );
    } catch (error) {
      handleApiError(error, "Unable to send OTP right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setNotice(null);

    const errors = validateEmail();

    if (method === "password") {
      if (!password) {
        errors.password = "Password is required.";
      }
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) return;

      setIsSubmitting(true);
      try {
        await login({ email: email.trim(), password });
        router.replace("/chat");
      } catch (error) {
        handleApiError(error, "Unable to sign in right now. Please try again.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!otpSent) {
      await handleRequestOtp();
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      errors.otp = "Please enter the 6-digit verification code.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await loginWithOtp({ email: email.trim(), otp: otp.trim() });
      router.replace("/chat");
    } catch (error) {
      handleApiError(error, "Invalid or expired verification code.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayError = formError ?? oauthError;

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

      <GoogleAuthButton mode="login" disabled={isSubmitting} />

      <div className="relative flex items-center py-0.5">
        <div className="grow border-t border-slate-200 dark:border-slate-800" />
        <span className="mx-3 shrink text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          or sign in with email
        </span>
        <div className="grow border-t border-slate-200 dark:border-slate-800" />
      </div>

      {/* Method Switch: Password vs Login with OTP */}
      <div
        role="tablist"
        aria-label="Authentication method"
        className="grid grid-cols-2 gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={method === "password"}
          onClick={() => switchMethod("password")}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
            method === "password"
              ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === "otp"}
          onClick={() => switchMethod("otp")}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
            method === "otp"
              ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Login with OTP
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {notice && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200">
            {notice}
          </div>
        )}

        <div className="space-y-1.5">
          <Input
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (otpSent) setOtpSent(false);
            }}
            error={fieldErrors.email}
            disabled={isSubmitting}
            required
          />
          {isGmailAddress(email) && (
            <p className="text-xs text-indigo-700 dark:text-indigo-400">
              Using Gmail? You can sign in quickly with{" "}
              <strong>Continue with Google</strong> above, or sign in below.
            </p>
          )}
        </div>

        {method === "password" ? (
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
        ) : (
          otpSent && (
            <div className="space-y-2">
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
                <span>Code expires in 5 minutes</span>
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={cooldown > 0 || isSubmitting}
                  className="font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:text-slate-400 dark:text-indigo-400 dark:hover:text-indigo-300 dark:disabled:text-slate-600"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
                </button>
              </div>
            </div>
          )
        )}

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
        >
          {method === "password"
            ? isSubmitting
              ? "Signing in..."
              : "Sign in"
            : otpSent
              ? isSubmitting
                ? "Verifying..."
                : "Verify OTP & Sign in"
              : isSubmitting
                ? "Sending OTP..."
                : "Send Email OTP"}
        </Button>

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
          >
            Create one
          </Link>
        </p>
      </form>
    </div>
  );
}
