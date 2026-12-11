import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  buildCookieOptions,
  getBackendBaseUrl,
  getPublicOrigin,
  GOOGLE_STATE_COOKIE_NAME,
} from "@/lib/server-api";

const redirectWithError = (
  origin: string,
  path: string,
  message: string
): NextResponse => {
  const target = new URL(path, origin);
  target.searchParams.set("error", message);
  const res = NextResponse.redirect(target);
  res.cookies.set(GOOGLE_STATE_COOKIE_NAME, "", buildCookieOptions(0));
  return res;
};

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const publicOrigin = getPublicOrigin(request);
  const code = reqUrl.searchParams.get("code");
  const returnedState = reqUrl.searchParams.get("state");
  const googleError = reqUrl.searchParams.get("error");

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(GOOGLE_STATE_COOKIE_NAME)?.value;

  let expectedState: string | null = null;
  let returnPath = "/login";

  if (rawStateCookie) {
    try {
      const parsed = JSON.parse(rawStateCookie) as {
        state?: string;
        returnPath?: string;
      };
      expectedState = parsed.state ?? null;
      if (parsed.returnPath === "/signup" || parsed.returnPath === "/login") {
        returnPath = parsed.returnPath;
      }
    } catch {
      expectedState = null;
    }
  }

  if (googleError) {
    return redirectWithError(
      publicOrigin,
      returnPath,
      googleError === "access_denied"
        ? "Google sign-in was canceled."
        : "Google authentication failed. Please try again."
    );
  }

  if (!code || !returnedState || !expectedState || returnedState !== expectedState) {
    return redirectWithError(
      publicOrigin,
      returnPath,
      "Invalid Google sign-in session. Please try again."
    );
  }

  const redirectUri = `${publicOrigin}/api/auth/google/callback`;

  try {
    const upstream = await fetch(`${getBackendBaseUrl()}/api/auth/google/callback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, redirectUri }),
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({}))) as {
      token?: string;
      message?: string;
    };

    if (!upstream.ok || !data.token) {
      return redirectWithError(
        publicOrigin,
        returnPath,
        data.message || "Google authentication failed."
      );
    }

    const response = NextResponse.redirect(new URL("/chat", publicOrigin));
    response.cookies.set(GOOGLE_STATE_COOKIE_NAME, "", buildCookieOptions(0));
    response.cookies.set(
      AUTH_COOKIE_NAME,
      data.token,
      buildCookieOptions(60 * 60 * 24)
    );
    return response;
  } catch {
    return redirectWithError(
      publicOrigin,
      returnPath,
      "Unable to reach the authentication server."
    );
  }
}
