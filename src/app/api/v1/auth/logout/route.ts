import { NextResponse } from "next/server";
import { apiError, clearSessionCookie, deleteSessionByCookie } from "@/lib/auth";

export async function POST() {
  try {
    await deleteSessionByCookie();
    const res = NextResponse.json({ ok: true });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    return apiError(err);
  }
}
