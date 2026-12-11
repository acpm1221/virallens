import { Request, Response } from "express";
import { z } from "zod";
import {
  ProviderDeliveryError,
  ProviderNotConfiguredError,
} from "../providers/notification.provider";
import {
  AuthError,
  authenticateWithGoogle,
  getGoogleAuthorizationUrl,
  getUserById,
  loginWithPassword,
  registerUser,
  requestLoginOtp,
  resendSignupOtp,
  verifyLoginOtp,
  verifySignupOtp,
} from "../services/auth.service";
import { OtpError } from "../services/otp.service";
import { AuthenticatedRequest } from "../types/auth.types";
import {
  googleCallbackSchema,
  googleUrlQuerySchema,
  passwordLoginSchema,
  requestLoginOtpSchema,
  resendSignupOtpSchema,
  signupSchema,
  verifyLoginOtpSchema,
  verifySignupOtpSchema,
} from "../validators/auth.validator";

const formatValidationErrors = (issues: z.ZodIssue[]) =>
  issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));

const sendValidationError = (res: Response, issues: z.ZodIssue[]): void => {
  res.status(400).json({
    success: false,
    message: issues[0]?.message || "Validation failed",
    errors: formatValidationErrors(issues),
  });
};

const handleAuthError = (
  res: Response,
  error: unknown,
  context: string
): void => {
  if (error instanceof AuthError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.details ?? {}),
    });
    return;
  }

  if (error instanceof OtpError) {
    if (error.retryAfterSeconds) {
      res.setHeader("Retry-After", String(error.retryAfterSeconds));
    }
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.retryAfterSeconds
        ? { retryAfterSeconds: error.retryAfterSeconds }
        : {}),
    });
    return;
  }

  if (
    error instanceof ProviderNotConfiguredError ||
    error instanceof ProviderDeliveryError
  ) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      providerConfigured: !(error instanceof ProviderNotConfiguredError),
    });
    return;
  }

  console.error(`${context} failed:`, error);
  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export const signup = async (req: Request, res: Response): Promise<void> => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const result = await registerUser(parsed.data);

    res.status(201).json({
      success: true,
      message: `Account created. Enter the 6-digit OTP sent to ${result.email} to activate your account.`,
      verificationRequired: true,
      email: result.email,
      otpExpiresInMinutes: result.otpExpiresInMinutes,
      resendCooldownSeconds: result.resendCooldownSeconds,
      user: result.user,
    });
  } catch (error) {
    handleAuthError(res, error, "Signup");
  }
};

export const verifySignup = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsed = verifySignupOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const result = await verifySignupOtp(parsed.data);

    res.status(200).json({
      success: true,
      message: "Email verified and account activated successfully.",
      activated: result.activated,
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    handleAuthError(res, error, "Verify signup OTP");
  }
};

export const resendSignupVerificationOtp = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsed = resendSignupOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const result = await resendSignupOtp(parsed.data);

    res.status(200).json({
      success: true,
      message:
        "If this email requires verification, a new 6-digit code has been sent.",
      ...(result.cooldownSeconds
        ? {
            resendCooldownSeconds: result.cooldownSeconds,
            otpExpiresInMinutes: result.expiresInMinutes,
          }
        : {}),
    });
  } catch (error) {
    handleAuthError(res, error, "Resend signup OTP");
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const parsed = passwordLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const { token, user } = await loginWithPassword(parsed.data);

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user,
    });
  } catch (error) {
    handleAuthError(res, error, "Password login");
  }
};

export const requestOtpLogin = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsed = requestLoginOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const delivery = await requestLoginOtp(parsed.data);

    res.status(200).json({
      success: true,
      message:
        "If a verified account matches this email, a 6-digit login code has been sent.",
      ...(delivery.cooldownSeconds
        ? {
            resendCooldownSeconds: delivery.cooldownSeconds,
            otpExpiresInMinutes: delivery.expiresInMinutes,
          }
        : {}),
    });
  } catch (error) {
    handleAuthError(res, error, "Request login OTP");
  }
};

export const verifyOtpLogin = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsed = verifyLoginOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const { token, user } = await verifyLoginOtp(parsed.data);

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user,
    });
  } catch (error) {
    handleAuthError(res, error, "Verify login OTP");
  }
};

export const googleAuthUrl = (req: Request, res: Response): void => {
  const parsed = googleUrlQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const url = getGoogleAuthorizationUrl(parsed.data);
    res.status(200).json({
      success: true,
      url,
    });
  } catch (error) {
    handleAuthError(res, error, "Google auth URL");
  }
};

export const googleAuthCallback = async (
  req: Request,
  res: Response
): Promise<void> => {
  const parsed = googleCallbackSchema.safeParse(req.body);
  if (!parsed.success) {
    sendValidationError(res, parsed.error.issues);
    return;
  }

  try {
    const result = await authenticateWithGoogle(parsed.data);
    res.status(200).json({
      success: true,
      message: result.isNewUser
        ? "Signed up with Google successfully"
        : "Signed in with Google successfully",
      token: result.token,
      user: result.user,
      isNewUser: result.isNewUser,
    });
  } catch (error) {
    handleAuthError(res, error, "Google auth callback");
  }
};

export const getMe = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  try {
    const user = await getUserById(req.user.id);
    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    handleAuthError(res, error, "Get current user");
  }
};

export const logout = (_req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
};
