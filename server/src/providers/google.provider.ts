import {
  isUsableEnvValue,
  ProviderDeliveryError,
  ProviderNotConfiguredError,
} from "./notification.provider";

export interface GoogleUserProfile {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface GoogleOAuthProvider {
  isConfigured(): boolean;
  getAuthorizationUrl(params: { redirectUri: string; state: string }): string;
  exchangeCodeForUser(params: {
    code: string;
    redirectUri: string;
  }): Promise<GoogleUserProfile>;
}

/**
 * Standard Google OAuth 2.0 Authorization Code client using built-in fetch.
 * Requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.
 */
export class HttpGoogleOAuthProvider implements GoogleOAuthProvider {
  private resolveCredentials(): { clientId: string; clientSecret: string } | null {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!isUsableEnvValue(clientId) || !isUsableEnvValue(clientSecret)) {
      return null;
    }
    return {
      clientId: clientId.trim(),
      clientSecret: clientSecret.trim(),
    };
  }

  isConfigured(): boolean {
    return this.resolveCredentials() !== null;
  }

  getAuthorizationUrl(params: { redirectUri: string; state: string }): string {
    const creds = this.resolveCredentials();
    if (!creds) {
      throw new ProviderNotConfiguredError(
        "Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env."
      );
    }

    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", creds.clientId);
    url.searchParams.set("redirect_uri", params.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", "openid email profile");
    url.searchParams.set("state", params.state);
    url.searchParams.set("prompt", "select_account");
    return url.toString();
  }

  async exchangeCodeForUser(params: {
    code: string;
    redirectUri: string;
  }): Promise<GoogleUserProfile> {
    const creds = this.resolveCredentials();
    if (!creds) {
      throw new ProviderNotConfiguredError(
        "Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env."
      );
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: "authorization_code",
      }).toString(),
      signal: AbortSignal.timeout(10000),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => "");
      console.error(
        `Google OAuth token exchange failed (${tokenRes.status}):`,
        errText.slice(0, 300)
      );
      throw new ProviderDeliveryError(
        "Google authentication could not be completed. Please try again."
      );
    }

    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
    };

    if (!tokenData.access_token) {
      throw new ProviderDeliveryError(
        "Google OAuth did not return an access token."
      );
    }

    const userInfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!userInfoRes.ok) {
      throw new ProviderDeliveryError(
        "Unable to fetch your Google account profile."
      );
    }

    const profile = (await userInfoRes.json().catch(() => ({}))) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profile.sub || !profile.email) {
      throw new ProviderDeliveryError(
        "Google account profile is missing an email address."
      );
    }

    return {
      googleId: profile.sub,
      email: profile.email.trim().toLowerCase(),
      emailVerified: Boolean(profile.email_verified),
      name: (profile.name || profile.email.split("@")[0] || "Google User")
        .trim()
        .slice(0, 100),
    };
  }
}

export const defaultGoogleProvider: GoogleOAuthProvider =
  new HttpGoogleOAuthProvider();
