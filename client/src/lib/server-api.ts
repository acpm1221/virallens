import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const AUTH_COOKIE_NAME = "virallens_token";
export const GOOGLE_STATE_COOKIE_NAME = "virallens_google_state";

export function getBackendBaseUrl(): string {
  const url =
    process.env.API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    "http://localhost:5000";
  return url.replace(/\/+$/, "");
}

export async function getAuthTokenFromCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null;
}

export function buildCookieOptions(maxAgeSeconds = 60 * 60 * 24) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function proxyAuthenticatedJson(
  backendPath: string,
  init: RequestInit = {}
): Promise<NextResponse> {
  const token = await getAuthTokenFromCookie();

  if (!token) {
    return NextResponse.json(
      { success: false, message: "Authentication required." },
      { status: 401 }
    );
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  try {
    const upstream = await fetch(`${getBackendBaseUrl()}${backendPath}`, {
      ...init,
      headers,
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => ({
      success: false,
      message: "Unexpected response from backend server.",
    }));

    const response = NextResponse.json(data, { status: upstream.status });
    if (upstream.status === 401) {
      response.cookies.set(AUTH_COOKIE_NAME, "", buildCookieOptions(0));
    }
    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to reach the backend server." },
      { status: 502 }
    );
  }
}

/**
 * Proxies public/unauthenticated auth POST requests to Express and promotes
 * any returned JWT `token` into an HttpOnly cookie without exposing it to JS.
 */
export async function proxyAuthPost(
  backendPath: string,
  request: Request
): Promise<NextResponse> {
  try {
    const body = await request.json();

    const upstream = await fetch(`${getBackendBaseUrl()}${backendPath}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({
      success: false,
      message: "Unexpected response from backend server.",
    }))) as Record<string, unknown>;

    const { token, ...safeData } = data;
    const response = NextResponse.json(safeData, { status: upstream.status });

    if (upstream.ok && typeof token === "string" && token.length > 0) {
      response.cookies.set(
        AUTH_COOKIE_NAME,
        token,
        buildCookieOptions(60 * 60 * 24)
      );
    }

    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to reach the backend server." },
      { status: 502 }
    );
  }
}
