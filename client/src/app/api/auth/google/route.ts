import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  buildCookieOptions,
  getBackendBaseUrl,
  getPublicOrigin,
  GOOGLE_STATE_COOKIE_NAME,
} from "@/lib/server-api";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const publicOrigin = getPublicOrigin(request);
  const mode = reqUrl.searchParams.get("mode") === "signup" ? "signup" : "login";
  const returnPath = mode === "signup" ? "/signup" : "/login";
  const redirectUri = `${publicOrigin}/api/auth/google/callback`;
  const state = crypto.randomBytes(24).toString("hex");

  try {
    const backendUrl = new URL(`${getBackendBaseUrl()}/api/auth/google/url`);
    backendUrl.searchParams.set("redirectUri", redirectUri);
    backendUrl.searchParams.set("state", state);

    const upstream = await fetch(backendUrl.toString(), {
      method: "GET",
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({}))) as {
      url?: string;
      message?: string;
    };

    if (!upstream.ok || !data.url) {
      const errorUrl = new URL(returnPath, publicOrigin);
      errorUrl.searchParams.set(
        "error",
        data.message || "Google Sign-In is not available right now."
      );
      return NextResponse.redirect(errorUrl);
    }

    const response = NextResponse.redirect(data.url);
    response.cookies.set(
      GOOGLE_STATE_COOKIE_NAME,
      JSON.stringify({ state, returnPath }),
      buildCookieOptions(600)
    );
    return response;
  } catch {
    const errorUrl = new URL(returnPath, publicOrigin);
    errorUrl.searchParams.set("error", "Unable to reach authentication server.");
    return NextResponse.redirect(errorUrl);
  }
}
