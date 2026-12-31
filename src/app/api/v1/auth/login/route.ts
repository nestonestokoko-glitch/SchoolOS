import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, attachSessionCookie, createSession, logAudit } from "@/lib/auth";
import { execute, query, queryOne } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { isDisabledDemoAccount } from "@/lib/demo";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function POST(req: NextRequest) {
  try {
    const body = loginSchema.parse(await req.json());
    const user = await queryOne<
      RowDataPacket & {
        id: string;
        full_name: string;
        email: string;
        password_hash: string;
        is_super_admin: number;
        is_active: number;
      }
    >(
      `SELECT id, full_name, email, password_hash, is_super_admin, is_active
       FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [body.email.trim()]
    );

    if (!user || !user.is_active || isDisabledDemoAccount(user.email) || !verifyPassword(body.password, user.password_hash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const memberships = await query<RowDataPacket & { school_id: string; school_name: string }>(
      `SELECT sm.school_id, sc.name AS school_name
       FROM school_memberships sm
       INNER JOIN schools sc ON sc.id = sm.school_id
       WHERE sm.user_id = ? AND sm.status = 'active'
       ORDER BY sc.created_at ASC`,
      [user.id]
    );

    const activeSchoolId = memberships[0]?.school_id ?? null;
    await execute(`UPDATE users SET last_login_at = NOW() WHERE id = ?`, [user.id]);

    const { token, expiresAt } = await createSession(
      user.id,
      activeSchoolId,
      req.headers.get("user-agent")
    );

    await logAudit({
      schoolId: activeSchoolId,
      userId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      summary: `${user.full_name} signed in`,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        isSuperAdmin: Boolean(user.is_super_admin),
        schoolId: activeSchoolId,
      },
    });
    attachSessionCookie(res, token, expiresAt);
    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    }
    return apiError(err, "Unable to sign in.");
  }
}
