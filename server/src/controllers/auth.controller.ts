import { Request, Response } from "express";
import { z } from "zod";
import {
  AuthError,
  getUserById,
  loginUser,
  registerUser,
} from "../services/auth.service";
import { AuthenticatedRequest } from "../types/auth.types";
import { loginSchema, signupSchema } from "../validators/auth.validator";

const formatValidationErrors = (issues: z.ZodIssue[]) =>
  issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));

const handleAuthError = (
  res: Response,
  error: unknown,
  context: string
): void => {
  if (error instanceof AuthError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  console.error(`${context} failed:`, error);
  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

/**
 * POST /api/auth/signup
 */
export const signup = async (req: Request, res: Response): Promise<void> => {
  const parsed = signupSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatValidationErrors(parsed.error.issues),
    });
    return;
  }

  try {
    const user = await registerUser(parsed.data);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      user,
    });
  } catch (error) {
    handleAuthError(res, error, "Signup");
  }
};

/**
 * POST /api/auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatValidationErrors(parsed.error.issues),
    });
    return;
  }

  try {
    const { token, user } = await loginUser(parsed.data);

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user,
    });
  } catch (error) {
    handleAuthError(res, error, "Login");
  }
};

/**
 * GET /api/auth/me
 */
export const getMe = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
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
