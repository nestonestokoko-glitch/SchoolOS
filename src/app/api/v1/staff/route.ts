import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { query, withTransaction } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { newId, todayISO } from "@/lib/format";
import { optionalDate } from "@/lib/validation";

export async function GET() {
  try {
    const auth = await requireSchoolPerm("staff.view");
    if (auth.error) return auth.error;
    const staff = await query<RowDataPacket>(
      `SELECT sf.id, sf.employee_code, sf.full_name, sf.designation, sf.department,
              sf.phone, sf.email, sf.joining_date, sf.status, sf.user_id,
              (SELECT GROUP_CONCAT(r.name SEPARATOR ', ')
               FROM school_memberships sm
               INNER JOIN membership_roles mr ON mr.membership_id = sm.id
               INNER JOIN roles r ON r.id = mr.role_id
               WHERE sm.school_id = sf.school_id AND sm.user_id = sf.user_id) AS role_names
       FROM staff sf
       WHERE sf.school_id = ?
       ORDER BY sf.full_name ASC`,
      [auth.schoolId]
    );
    return NextResponse.json({ staff });
  } catch (err) {
    return apiError(err);
  }
}

const createStaffSchema = z.object({
  fullName: z.string().min(2).max(140),
  employeeCode: z.string().max(40).optional(),
  designation: z.string().min(2).max(100),
  department: z.string().max(80).optional(),
  phone: z.string().max(32).optional(),
  email: z.string().email().optional().or(z.literal("")),
  joiningDate: optionalDate,
  createLogin: z.boolean().optional(),
  roleCode: z.enum(["principal", "administrator", "accountant", "teacher"]).optional(),
  password: z.string().min(8).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("staff.manage");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = createStaffSchema.parse(await req.json());

    const staffId = await withTransaction(async (conn) => {
      let userId: string | null = null;
      if (body.createLogin) {
        if (!body.email || !body.password) {
          throw new Error("Email and password (min 8 chars) are required to create a login account.");
        }
        const [dup] = await conn.execute<RowDataPacket[]>(`SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`, [body.email]);
        if (dup[0]) {
          userId = String(dup[0].id);
        } else {
          userId = newId();
          await conn.execute(
            `INSERT INTO users (id, full_name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)`,
            [userId, body.fullName.trim(), body.email.trim().toLowerCase(), body.phone || null, hashPassword(body.password)]
          );
        }

        const [roleRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM roles WHERE school_id = ? AND code = ? LIMIT 1`,
          [schoolId, body.roleCode || "teacher"]
        );
        if (roleRows[0]) {
          const [memRows] = await conn.execute<RowDataPacket[]>(
            `SELECT id FROM school_memberships WHERE school_id = ? AND user_id = ? LIMIT 1`,
            [schoolId, userId]
          );
          const memId = memRows[0] ? String(memRows[0].id) : newId();
          if (!memRows[0]) {
            await conn.execute(
              `INSERT INTO school_memberships (id, school_id, user_id, status) VALUES (?, ?, ?, 'active')`,
              [memId, schoolId, userId]
            );
          }
          await conn.execute(
            `INSERT IGNORE INTO membership_roles (membership_id, role_id) VALUES (?, ?)`,
            [memId, roleRows[0].id]
          );
        }
      }

      const id = newId();
      await conn.execute(
        `INSERT INTO staff (id, school_id, user_id, employee_code, full_name, designation, department, phone, email, joining_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          id, schoolId, userId, body.employeeCode?.trim() || null, body.fullName.trim(),
          body.designation.trim(), body.department?.trim() || null, body.phone?.trim() || null,
          body.email?.trim() || null, body.joiningDate || todayISO(),
        ]
      );
      return id;
    });

    await logAudit({ schoolId, userId: ctx.userId, action: "staff.created", entityType: "staff", entityId: staffId, summary: `Added staff member ${body.fullName}` });
    return NextResponse.json({ id: staffId }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
