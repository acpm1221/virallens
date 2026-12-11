import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  buildCookieOptions,
  getAuthTokenFromCookie,
  getBackendBaseUrl,
} from "@/lib/server-api";

export async function POST(request: Request) {
  const token = await getAuthTokenFromCookie();

  if (!token) {
    return NextResponse.json(
      { success: false, message: "Authentication required." },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();

    const upstream = await fetch(
      `${getBackendBaseUrl()}/api/documents/upload`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
        cache: "no-store",
      }
    );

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
      { success: false, message: "Unable to upload files to backend server." },
      { status: 502 }
    );
  }
}
