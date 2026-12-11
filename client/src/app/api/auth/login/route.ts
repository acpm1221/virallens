import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  buildCookieOptions,
  getBackendBaseUrl,
} from "@/lib/server-api";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const upstream = await fetch(`${getBackendBaseUrl()}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      token?: string;
      user?: unknown;
      errors?: unknown;
    };

    if (!upstream.ok || !data.token) {
      return NextResponse.json(
        {
          success: false,
          message: data.message || "Login failed.",
          errors: data.errors,
        },
        { status: upstream.status || 401 }
      );
    }

    const response = NextResponse.json(
      {
        success: true,
        message: data.message || "Login successful",
        user: data.user,
      },
      { status: 200 }
    );

    response.cookies.set(
      AUTH_COOKIE_NAME,
      data.token,
      buildCookieOptions(60 * 60 * 24)
    );

    return response;
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to reach the backend server." },
      { status: 502 }
    );
  }
}
