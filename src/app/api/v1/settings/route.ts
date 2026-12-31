import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne } from "@/lib/db";

export async function GET() {
  try {
    const auth = await requireSchoolPerm("settings.manage");
    if (auth.error) return auth.error;
    const { schoolId } = auth;

    const [school, roles, users, auditLogs, mysqlTables] = await Promise.all([
      queryOne<RowDataPacket>(`SELECT * FROM schools WHERE id = ? LIMIT 1`, [schoolId]),
      query<RowDataPacket>(
        `SELECT r.id, r.code, r.name, r.description,
                (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = r.id) AS perm_count
         FROM roles r WHERE r.school_id = ? ORDER BY r.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at,
                GROUP_CONCAT(r.name SEPARATOR ', ') AS roles
         FROM school_memberships sm
         INNER JOIN users u ON u.id = sm.user_id
         LEFT JOIN membership_roles mr ON mr.membership_id = sm.id
         LEFT JOIN roles r ON r.id = mr.role_id
         WHERE sm.school_id = ?
         GROUP BY u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at
         ORDER BY u.full_name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT al.action, al.entity_type, al.summary, al.created_at, u.full_name AS actor_name
         FROM audit_logs al LEFT JOIN users u ON u.id = al.user_id
         WHERE al.school_id = ?
         ORDER BY al.created_at DESC LIMIT 40`,
        [schoolId]
      ),
      process.env.DB_DRIVER === "sqlite" ? query<RowDataPacket>(
        `SELECT name AS tableName, 0 AS approxRows FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
      ) : query<RowDataPacket>(
        `SELECT table_name AS tableName, table_rows AS approxRows
         FROM information_schema.tables
         WHERE table_schema = ?
         ORDER BY table_name ASC`,
        [process.env.DB_NAME || "schoolos"]
      ),
    ]);

    return NextResponse.json({ school, roles, users, auditLogs, mysqlTables });
  } catch (err) {
    return apiError(err);
  }
}

const patchSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  board: z.string().max(60).optional(),
  phone: z.string().max(32).optional().nullable(),
  email: z.string().max(160).optional().nullable(),
  address: z.string().max(400).optional().nullable(),
  city: z.string().max(80).optional().nullable(),
  state: z.string().max(80).optional(),
  receiptPrefix: z.string().min(1).max(20).optional(),
  enabledModules: z.array(z.string()).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("settings.manage");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = patchSchema.parse(await req.json());

    const fields: string[] = [];
    const params: unknown[] = [];
    if (body.name !== undefined) { fields.push("name = ?"); params.push(body.name.trim()); }
    if (body.board !== undefined) { fields.push("board = ?"); params.push(body.board.trim()); }
    if (body.phone !== undefined) { fields.push("phone = ?"); params.push(body.phone); }
    if (body.email !== undefined) { fields.push("email = ?"); params.push(body.email); }
    if (body.address !== undefined) { fields.push("address = ?"); params.push(body.address); }
    if (body.city !== undefined) { fields.push("city = ?"); params.push(body.city); }
    if (body.state !== undefined) { fields.push("state = ?"); params.push(body.state); }
    if (body.receiptPrefix !== undefined) { fields.push("receipt_prefix = ?"); params.push(body.receiptPrefix.trim().toUpperCase()); }
    if (body.enabledModules !== undefined) { fields.push("enabled_modules = ?"); params.push(JSON.stringify(body.enabledModules)); }

    if (fields.length === 0) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    params.push(schoolId);
    await execute(`UPDATE schools SET ${fields.join(", ")} WHERE id = ?`, params);

    await logAudit({ schoolId, userId: ctx.userId, action: "school.settings_updated", entityType: "school", entityId: schoolId, summary: "Updated school settings" });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
