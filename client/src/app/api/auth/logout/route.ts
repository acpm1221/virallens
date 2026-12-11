import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, buildCookieOptions } from "@/lib/server-api";

export async function POST() {
  const response = NextResponse.json(
    { success: true, message: "Logged out successfully." },
    { status: 200 }
  );
  response.cookies.set(AUTH_COOKIE_NAME, "", buildCookieOptions(0));
  return response;
}
