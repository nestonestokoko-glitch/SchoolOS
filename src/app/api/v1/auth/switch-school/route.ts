import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, requireApiAuth } from "@/lib/auth";
import { execute, queryOne } from "@/lib/db";

const schema = z.object({ schoolId: z.string().uuid() });

export async function POST(req: NextRequest) {
  try {
    const auth = await requireApiAuth();
    if (auth.error) return auth.error;
    const { schoolId } = schema.parse(await req.json());

    if (!auth.ctx.isSuperAdmin) {
      const mem = await queryOne<RowDataPacket>(
        `SELECT id FROM school_memberships WHERE school_id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
        [schoolId, auth.ctx.userId]
      );
      if (!mem) {
        return NextResponse.json({ error: "You do not have access to this school." }, { status: 403 });
      }
    } else {
      const sc = await queryOne<RowDataPacket>(`SELECT id FROM schools WHERE id = ? LIMIT 1`, [schoolId]);
      if (!sc) return NextResponse.json({ error: "School not found." }, { status: 404 });
    }

    await execute(`UPDATE sessions SET school_id = ? WHERE id = ?`, [schoolId, auth.ctx.sessionId]);
    return NextResponse.json({ ok: true, schoolId });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: "Invalid school ID." }, { status: 400 });
    return apiError(err);
  }
}
