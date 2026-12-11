export type OtpPurpose = "email_signup" | "email_login";

export interface NotificationSendResult {
  provider: string;
  messageId?: string;
}

export interface SendEmailOtpParams {
  to: string;
  otp: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
  name?: string;
}

export interface EmailProvider {
  readonly name: string;
  isConfigured(): boolean;
  sendOtpEmail(params: SendEmailOtpParams): Promise<NotificationSendResult>;
}

export class ProviderNotConfiguredError extends Error {
  public readonly statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}

export class ProviderDeliveryError extends Error {
  public readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = "ProviderDeliveryError";
  }
}

export const isUsableEnvValue = (
  value: string | undefined
): value is string => {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.length > 0 &&
    !trimmed.startsWith("YOUR_") &&
    trimmed !== "changeme"
  );
};

const getEmailSubject = (purpose: OtpPurpose): string =>
  purpose === "email_signup"
    ? "Verify your email for ViralLens"
    : "Your ViralLens sign-in code";

const buildOtpEmailHtml = (params: SendEmailOtpParams): string => {
  const safeName = (params.name || "there").replace(/[<>&"']/g, "");
  const actionText =
    params.purpose === "email_signup"
      ? "verify your email and complete your ViralLens registration"
      : "sign in to your ViralLens account";

  return `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #0f172a;">
      <h2 style="margin-bottom: 8px;">ViralLens Verification Code</h2>
      <p style="color: #475569;">Hi ${safeName}, use the one-time code below to ${actionText}:</p>
      <div style="margin: 24px 0; padding: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; text-align: center;">
        <span style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #4338ca;">${params.otp}</span>
      </div>
      <p style="font-size: 13px; color: #64748b;">
        This code expires in ${params.expiresInMinutes} minutes. If you did not request this code, you can safely ignore this email.
      </p>
    </div>
  `.trim();
};

const buildOtpEmailText = (params: SendEmailOtpParams): string =>
  `Your ViralLens verification code is ${params.otp}. It expires in ${params.expiresInMinutes} minutes.`;

/**
 * Resend REST API email provider (requires EMAIL_PROVIDER_API_KEY and EMAIL_FROM).
 */
export class ResendEmailProvider implements EmailProvider {
  public readonly name = "resend";

  isConfigured(): boolean {
    return (
      isUsableEnvValue(process.env.EMAIL_PROVIDER_API_KEY) &&
      isUsableEnvValue(process.env.EMAIL_FROM)
    );
  }

  async sendOtpEmail(
    params: SendEmailOtpParams
  ): Promise<NotificationSendResult> {
    const apiKey = process.env.EMAIL_PROVIDER_API_KEY;
    const from = process.env.EMAIL_FROM;

    if (!isUsableEnvValue(apiKey) || !isUsableEnvValue(from)) {
      throw new ProviderNotConfiguredError(
        "Email OTP delivery is not configured. Set EMAIL_PROVIDER_API_KEY and EMAIL_FROM in server/.env."
      );
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: from.trim(),
        to: [params.to],
        subject: getEmailSubject(params.purpose),
        html: buildOtpEmailHtml(params),
        text: buildOtpEmailText(params),
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(
        `Resend email delivery failed with status ${response.status}:`,
        errorText.slice(0, 300)
      );
      throw new ProviderDeliveryError(
        "Failed to deliver verification email via email provider."
      );
    }

    const data = (await response.json().catch(() => ({}))) as { id?: string };
    return { provider: this.name, messageId: data.id };
  }
}

export const defaultEmailProvider: EmailProvider = new ResendEmailProvider();
