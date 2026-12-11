import { NextResponse } from "next/server";
import { getBackendBaseUrl } from "@/lib/server-api";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const upstream = await fetch(`${getBackendBaseUrl()}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => ({
      success: false,
      message: "Unexpected response from backend server.",
    }));

    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { success: false, message: "Unable to reach the backend server." },
      { status: 502 }
    );
  }
}
