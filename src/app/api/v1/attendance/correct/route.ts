import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { newId } from "@/lib/format";

const schema = z.object({
  recordId: z.string().uuid(),
  newStatus: z.enum(["present", "absent", "late", "excused"]),
  reason: z.string().min(4, "Please provide a reason for the attendance correction.").max(255),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("attendance.correct");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = schema.parse(await req.json());

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, status, student_id FROM attendance_records WHERE id = ? AND school_id = ? FOR UPDATE`,
        [body.recordId, schoolId]
      );
      const rec = rows[0];
      if (!rec) return null;
      const oldStatus = String(rec.status);
      if (oldStatus === body.newStatus) {
        return { same: true, oldStatus };
      }
      await conn.execute(`UPDATE attendance_records SET status = ?, remark = ? WHERE id = ? AND school_id = ?`, [
        body.newStatus,
        body.reason.trim(),
        body.recordId,
        schoolId,
      ]);
      await conn.execute(
        `INSERT INTO attendance_change_logs (id, school_id, record_id, old_status, new_status, reason, changed_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [newId(), schoolId, body.recordId, oldStatus, body.newStatus, body.reason.trim(), ctx.userId]
      );
      return { same: false, oldStatus };
    });

    if (!result) return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });
    if (result.same) return NextResponse.json({ error: "New status is the same as the current status." }, { status: 400 });

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "attendance.corrected",
      entityType: "attendance_record",
      entityId: body.recordId,
      summary: `Corrected attendance ${result.oldStatus} -> ${body.newStatus}: ${body.reason.trim()}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
