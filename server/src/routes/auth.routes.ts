import { Request, Router } from "express";
import {
  getMe,
  googleAuthCallback,
  googleAuthUrl,
  login,
  logout,
  requestOtpLogin,
  resendSignupVerificationOtp,
  signup,
  verifyOtpLogin,
  verifySignup,
} from "../controllers/auth.controller";
import { authenticate } from "../middleware/auth.middleware";
import { createAuthRateLimiter } from "../middleware/rateLimit.middleware";

const router = Router();

const extractEmailTargets = (req: Request): string[] => {
  const body = (req.body ?? {}) as { email?: string; identifier?: string };
  const targets: string[] = [];

  if (typeof body.email === "string" && body.email.trim()) {
    targets.push(`email:${body.email.trim().toLowerCase()}`);
  }
  if (typeof body.identifier === "string" && body.identifier.trim()) {
    targets.push(`email:${body.identifier.trim().toLowerCase()}`);
  }

  return targets;
};

const signupLimiter = createAuthRateLimiter({
  keyPrefix: "auth-signup",
  windowMs: 15 * 60 * 1000,
  maxByIp: 15,
  maxByTarget: 5,
  extractTargets: extractEmailTargets,
});

const otpSendLimiter = createAuthRateLimiter({
  keyPrefix: "auth-otp-send",
  windowMs: 15 * 60 * 1000,
  maxByIp: 25,
  maxByTarget: 6,
  extractTargets: extractEmailTargets,
});

const otpVerifyLimiter = createAuthRateLimiter({
  keyPrefix: "auth-otp-verify",
  windowMs: 15 * 60 * 1000,
  maxByIp: 40,
  maxByTarget: 10,
  extractTargets: extractEmailTargets,
});

const passwordLoginLimiter = createAuthRateLimiter({
  keyPrefix: "auth-password-login",
  windowMs: 15 * 60 * 1000,
  maxByIp: 30,
  maxByTarget: 10,
  extractTargets: extractEmailTargets,
});

const googleLimiter = createAuthRateLimiter({
  keyPrefix: "auth-google",
  windowMs: 15 * 60 * 1000,
  maxByIp: 40,
});

router.post("/signup", signupLimiter, signup);
router.post("/verify-signup-otp", otpVerifyLimiter, verifySignup);
router.post("/resend-signup-otp", otpSendLimiter, resendSignupVerificationOtp);

router.post("/login", passwordLoginLimiter, login);
router.post("/login/password", passwordLoginLimiter, login);
router.post("/login/request-otp", otpSendLimiter, requestOtpLogin);
router.post("/login/verify-otp", otpVerifyLimiter, verifyOtpLogin);

router.get("/google/url", googleLimiter, googleAuthUrl);
router.post("/google/callback", googleLimiter, googleAuthCallback);

router.get("/me", authenticate, getMe);
router.post("/logout", logout);

export default router;
