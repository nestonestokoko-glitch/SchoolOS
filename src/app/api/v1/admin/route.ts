import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSuperAdmin } from "@/lib/auth";
import { execute, query, withTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { newId } from "@/lib/format";
import { provisionSchoolDefaults } from "@/lib/school-bootstrap";

export async function GET() {
  try {
    const auth = await requireSuperAdmin();
    if (auth.error) return auth.error;

    const [schools, plans, logs] = await Promise.all([
      query<RowDataPacket>(
        `SELECT sc.id, sc.name, sc.slug, sc.board, sc.city, sc.state, sc.status, sc.enabled_modules, sc.created_at,
                (SELECT COUNT(*) FROM students st WHERE st.school_id = sc.id AND st.status = 'active') AS active_students,
                (SELECT COUNT(*) FROM users u INNER JOIN school_memberships sm ON sm.user_id = u.id WHERE sm.school_id = sc.id) AS total_users,
                sub.status AS sub_status, sub.billing_cycle, sub.renewal_date, sub.student_limit,
                pl.name AS plan_name, pl.monthly_price_paise
         FROM schools sc
         LEFT JOIN subscriptions sub ON sub.school_id = sc.id
         LEFT JOIN subscription_plans pl ON pl.id = sub.plan_id
         ORDER BY sc.created_at DESC`
      ),
      query<RowDataPacket>(`SELECT * FROM subscription_plans ORDER BY monthly_price_paise ASC`),
      query<RowDataPacket>(
        `SELECT al.action, al.summary, al.created_at, sc.name AS school_name, u.full_name AS actor_name
         FROM audit_logs al
         LEFT JOIN schools sc ON sc.id = al.school_id
         LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.created_at DESC LIMIT 40`
      ),
    ]);

    return NextResponse.json({ schools, plans, logs });
  } catch (err) {
    return apiError(err);
  }
}

const patchSchema = z.object({
  schoolId: z.string().uuid(),
  status: z.enum(["trial", "active", "past_due", "suspended", "cancelled"]).optional(),
  enabledModules: z.array(z.string()).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin();
    if (auth.error) return auth.error;
    const body = patchSchema.parse(await req.json());

    if (body.status) {
      await execute(`UPDATE schools SET status = ? WHERE id = ?`, [body.status, body.schoolId]);
      await execute(`UPDATE subscriptions SET status = ? WHERE school_id = ?`, [body.status, body.schoolId]);
    }
    if (body.enabledModules) {
      await execute(`UPDATE schools SET enabled_modules = ? WHERE id = ?`, [JSON.stringify(body.enabledModules), body.schoolId]);
    }

    await logAudit({
      schoolId: body.schoolId,
      userId: auth.ctx.userId,
      action: "platform.school_updated",
      entityType: "school",
      entityId: body.schoolId,
      summary: `Super admin updated school status/modules`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}

const createSchoolSchema = z.object({
  schoolName: z.string().min(2).max(160),
  city: z.string().max(80).optional(),
  board: z.string().max(40).optional(),
  ownerName: z.string().min(2).max(120),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().min(8),
  planCode: z.enum(["starter", "growth", "pro", "enterprise"]).default("growth"),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSuperAdmin();
    if (auth.error) return auth.error;
    const body = createSchoolSchema.parse(await req.json());

    const result = await withTransaction(async (conn) => {
      const uid = newId();
      await conn.execute(
        `INSERT INTO users (id, full_name, email, password_hash) VALUES (?, ?, ?, ?)`,
        [uid, body.ownerName.trim(), body.ownerEmail.trim().toLowerCase(), hashPassword(body.ownerPassword)]
      );
      return provisionSchoolDefaults(conn, {
        schoolName: body.schoolName.trim(),
        city: body.city?.trim(),
        board: body.board?.trim() || "CBSE",
        ownerUserId: uid,
        planCode: body.planCode,
      });
    });

    await logAudit({
      schoolId: result.schoolId,
      userId: auth.ctx.userId,
      action: "platform.school_created",
      entityType: "school",
      entityId: result.schoolId,
      summary: `Super admin provisioned school "${body.schoolName}"`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
