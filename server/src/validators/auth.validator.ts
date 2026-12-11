import { z } from "zod";

export const PHONE_REGEX = /^\+?[1-9]\d{9,14}$/;

export const normalizePhoneNumber = (value: string): string =>
  value.trim().replace(/[\s\-().]/g, "");

const emptyStringToUndefined = (val: unknown): unknown =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

export const signupSchema = z
  .object({
    name: z
      .string({ error: "Name is required" })
      .trim()
      .min(2, "Name must be at least 2 characters long")
      .max(100, "Name must not exceed 100 characters"),
    email: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email("Please provide a valid email address"))
        .pipe(z.string().max(255, "Email must not exceed 255 characters"))
        .optional()
    ),
    phoneNumber: z.preprocess(
      emptyStringToUndefined,
      z
        .string()
        .trim()
        .transform((val) => normalizePhoneNumber(val))
        .refine(
          (val) => PHONE_REGEX.test(val),
          "Please provide a valid mobile number (10 to 15 digits, optional leading +)"
        )
        .optional()
    ),
    password: z
      .string({ error: "Password is required" })
      .min(8, "Password must be at least 8 characters long")
      .max(128, "Password must not exceed 128 characters"),
  })
  .superRefine((data, ctx) => {
    if (!data.email && !data.phoneNumber) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Please provide an email address or a mobile number",
      });
    }
  });

export const loginSchema = z
  .object({
    identifier: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    email: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    phoneNumber: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    password: z
      .string({ error: "Password is required" })
      .min(1, "Password is required"),
  })
  .superRefine((data, ctx) => {
    const raw = data.identifier ?? data.email ?? data.phoneNumber;
    if (!raw) {
      ctx.addIssue({
        code: "custom",
        path: ["identifier"],
        message: "Email or mobile number is required",
      });
      return;
    }

    if (raw.includes("@")) {
      const parsedEmail = z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email("Please provide a valid email address"))
        .safeParse(raw);
      if (!parsedEmail.success) {
        ctx.addIssue({
          code: "custom",
          path: [data.identifier ? "identifier" : "email"],
          message: "Please provide a valid email address",
        });
      }
      return;
    }

    const normalizedPhone = normalizePhoneNumber(raw);
    if (!PHONE_REGEX.test(normalizedPhone)) {
      ctx.addIssue({
        code: "custom",
        path: [data.identifier ? "identifier" : "phoneNumber"],
        message:
          "Please provide a valid email address or mobile number (10 to 15 digits)",
      });
    }
  });
