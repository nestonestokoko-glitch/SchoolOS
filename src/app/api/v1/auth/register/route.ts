import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, attachSessionCookie, createSession, logAudit } from "@/lib/auth";
import { queryOne, withTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { newId } from "@/lib/format";
import { provisionSchoolDefaults } from "@/lib/school-bootstrap";
import { isDisabledDemoAccount } from "@/lib/demo";

const registerSchema = z.object({
  schoolName: z.string().min(2, "School name is required.").max(140),
  board: z.string().max(40).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  ownerName: z.string().min(2, "Your name is required.").max(120),
  email: z.string().email("Enter a valid email address."),
  phone: z.string().max(24).optional(),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export async function POST(req: NextRequest) {
  try {
    const body = registerSchema.parse(await req.json());
    const email = body.email.trim().toLowerCase();
    if (isDisabledDemoAccount(email)) return NextResponse.json({ error: "Use a different email address." }, { status: 400 });

    const existing = await queryOne<RowDataPacket>(`SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1`, [email]);
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const { userId, schoolId } = await withTransaction(async (conn) => {
      const uid = newId();
      await conn.execute(
        `INSERT INTO users (id, full_name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)`,
        [uid, body.ownerName.trim(), email, body.phone?.trim() || null, hashPassword(body.password)]
      );
      const provisioned = await provisionSchoolDefaults(conn, {
        schoolName: body.schoolName.trim(),
        board: body.board?.trim() || "CBSE",
        city: body.city?.trim() || undefined,
        state: body.state?.trim() || "Bihar",
        phone: body.phone?.trim() || undefined,
        email,
        ownerUserId: uid,
      });
      return { userId: uid, schoolId: provisioned.schoolId };
    });

    const { token, expiresAt } = await createSession(userId, schoolId, req.headers.get("user-agent"));
    await logAudit({
      schoolId,
      userId,
      action: "school.registered",
      entityType: "school",
      entityId: schoolId,
      summary: `Registered school "${body.schoolName.trim()}"`,
    });

    const res = NextResponse.json({ ok: true, schoolId, userId }, { status: 201 });
    attachSessionCookie(res, token, expiresAt);
    return res;
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    }
    return apiError(err, "Unable to register school.");
  }
}
