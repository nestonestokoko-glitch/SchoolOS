import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { apiError, getSessionContext } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET() {
  try {
    const ctx = await getSessionContext();
    if (!ctx) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    const schools = ctx.isSuperAdmin
      ? await query<RowDataPacket & { id: string; name: string; city: string | null; status: string }>(
          `SELECT id, name, city, status FROM schools ORDER BY created_at ASC`
        )
      : await query<RowDataPacket & { id: string; name: string; city: string | null; status: string }>(
          `SELECT sc.id, sc.name, sc.city, sc.status
           FROM school_memberships sm
           INNER JOIN schools sc ON sc.id = sm.school_id
           WHERE sm.user_id = ? AND sm.status = 'active'
           ORDER BY sc.created_at ASC`,
          [ctx.userId]
        );

    const unreadRow = ctx.schoolId
      ? await query<RowDataPacket & { total: number }>(
          `SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND school_id = ? AND is_read = 0`,
          [ctx.userId, ctx.schoolId]
        )
      : [];

    return NextResponse.json({
      user: ctx,
      schools,
      unreadNotifications: Number(unreadRow[0]?.total ?? 0),
    });
  } catch (err) {
    return apiError(err);
  }
}
