import { z } from "zod";

export const OTP_CODE_REGEX = /^\d{6}$/;

const emptyStringToUndefined = (val: unknown): unknown =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const emailFieldSchema = z
  .string({ error: "Email address is required" })
  .trim()
  .toLowerCase()
  .pipe(z.email("Please provide a valid email address"))
  .pipe(z.string().max(255, "Email must not exceed 255 characters"));

const otpFieldSchema = z
  .string({ error: "Verification code is required" })
  .trim()
  .regex(OTP_CODE_REGEX, "Verification code must be a 6-digit number");

export const signupSchema = z
  .object({
    name: z
      .string({ error: "Full name is required" })
      .trim()
      .min(2, "Name must be at least 2 characters long")
      .max(100, "Name must not exceed 100 characters"),
    email: emailFieldSchema,
    password: z
      .string({ error: "Password is required" })
      .min(8, "Password must be at least 8 characters long")
      .max(128, "Password must not exceed 128 characters")
      .refine(
        (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
        "Password must include at least one letter and one number"
      ),
    confirmPassword: z
      .string({ error: "Please confirm your password" })
      .min(1, "Please confirm your password"),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

export const verifySignupOtpSchema = z.object({
  email: emailFieldSchema,
  otp: otpFieldSchema,
});

export const resendSignupOtpSchema = z.object({
  email: emailFieldSchema,
});

export const passwordLoginSchema = z
  .object({
    email: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    identifier: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    password: z
      .string({ error: "Password is required" })
      .min(1, "Password is required"),
  })
  .superRefine((data, ctx) => {
    const rawEmail = data.email ?? data.identifier;
    if (!rawEmail) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Email address is required",
      });
      return;
    }
    if (!emailFieldSchema.safeParse(rawEmail).success) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Please provide a valid email address",
      });
    }
  });

export const requestLoginOtpSchema = z.object({
  email: emailFieldSchema,
});

export const verifyLoginOtpSchema = z.object({
  email: emailFieldSchema,
  otp: otpFieldSchema,
});

export const googleUrlQuerySchema = z.object({
  redirectUri: z.url("Valid redirectUri is required"),
  state: z.string().trim().min(16, "Valid OAuth state is required").max(256),
});

export const googleCallbackSchema = z.object({
  code: z.string().trim().min(1, "Authorization code is required"),
  redirectUri: z.url("Valid redirectUri is required"),
});

export const loginSchema = passwordLoginSchema;
