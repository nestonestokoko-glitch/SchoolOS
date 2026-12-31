import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, hasPerm, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne, withTransaction } from "@/lib/db";
import { findOrCreateSection } from "@/lib/sections";
import { optionalDate } from "@/lib/validation";
import { todayISO } from "@/lib/format";

const patchSchema = z.object({
  fullName: z.string().min(2).max(140).optional(),
  dob: optionalDate,
  gender: z.string().max(24).nullable().optional(),
  bloodGroup: z.string().max(10).nullable().optional(),
  address: z.string().max(400).nullable().optional(),
  classId: z.string().uuid().optional(),
  sectionId: z.string().uuid().optional(),
  sectionName: z.string().trim().min(1).max(30).optional(),
  rollNo: z.number().int().positive().nullable().optional(),
  penNo: z.string().max(40).nullable().optional(),
  status: z.enum(["active", "transferred", "archived"]).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSchoolPerm("students.view");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const { id } = await context.params;

    const student = await queryOne<RowDataPacket>(
      `SELECT st.*, c.name AS class_name, sec.name AS section_name, ay.name AS academic_year_name
       FROM students st
       LEFT JOIN classes c ON c.id = st.class_id
       LEFT JOIN sections sec ON sec.id = st.section_id
       LEFT JOIN academic_years ay ON ay.id = st.academic_year_id
       WHERE st.id = ? AND st.school_id = ?
       LIMIT 1`,
      [id, schoolId]
    );
    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    const guardians = await query<RowDataPacket>(
      `SELECT g.*, sg.relationship, sg.is_primary, sg.is_emergency
       FROM student_guardians sg
       INNER JOIN guardians g ON g.id = sg.guardian_id
       WHERE sg.student_id = ? AND g.school_id = ?`,
      [id, schoolId]
    );

    const attendance = await query<RowDataPacket>(
      `SELECT s.session_date, ar.status, ar.remark
       FROM attendance_records ar
       INNER JOIN attendance_sessions s ON s.id = ar.session_id
       WHERE ar.student_id = ? AND ar.school_id = ?
       ORDER BY s.session_date DESC
       LIMIT 30`,
      [id, schoolId]
    );

    const canSeeFees = hasPerm(ctx, "fees.view");
    const invoices = canSeeFees
      ? await query<RowDataPacket>(
          `SELECT id, invoice_no, billing_label, due_date, total_paise, paid_paise, status
           FROM fee_invoices WHERE student_id = ? AND school_id = ? ORDER BY due_date DESC`,
          [id, schoolId]
        )
      : [];
    const payments = canSeeFees
      ? await query<RowDataPacket>(
          `SELECT id, receipt_no, amount_paise, paid_on, reference_note, status
           FROM payments WHERE student_id = ? AND school_id = ? ORDER BY paid_on DESC`,
          [id, schoolId]
        )
      : [];

    const results = await query<RowDataPacket>(
      `SELECT e.name AS exam_name, e.status AS exam_status, sub.name AS subject_name,
              es.max_marks, m.marks_obtained, m.is_absent, m.teacher_remark
       FROM marks m
       INNER JOIN exam_subjects es ON es.id = m.exam_subject_id
       INNER JOIN exams e ON e.id = es.exam_id
       INNER JOIN subjects sub ON sub.id = es.subject_id
       WHERE m.student_id = ? AND m.school_id = ?
       ORDER BY e.created_at DESC, sub.name ASC`,
      [id, schoolId]
    );

    const activity = await query<RowDataPacket>(
      `SELECT action, summary, created_at FROM audit_logs
       WHERE school_id = ? AND entity_type = 'student' AND entity_id = ?
       ORDER BY created_at DESC LIMIT 20`,
      [schoolId, id]
    );

    return NextResponse.json({
      student,
      guardians,
      attendance,
      invoices: canSeeFees ? invoices : null,
      payments: canSeeFees ? payments : null,
      results,
      activity,
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSchoolPerm("students.update");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const { id } = await context.params;
    const body = patchSchema.parse(await req.json());
    if (body.dob && body.dob > todayISO()) {
      return NextResponse.json({ error: "Date of birth cannot be in the future." }, { status: 400 });
    }
    let resolvedSectionId = body.sectionId;
    if (body.classId !== undefined || body.sectionId !== undefined || body.sectionName !== undefined) {
      const student = await queryOne<RowDataPacket>("SELECT class_id, section_id FROM students WHERE id = ? AND school_id = ?", [id, schoolId]);
      if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
      const targetClassId = String(body.classId || student.class_id || "");
      if (body.sectionName !== undefined && !body.sectionId) {
        const cls = await queryOne<RowDataPacket>("SELECT id FROM classes WHERE id = ? AND school_id = ?", [targetClassId, schoolId]);
        if (!cls) return NextResponse.json({ error: "Select a valid class from your school." }, { status: 400 });
        resolvedSectionId = await withTransaction(async (conn) =>
          findOrCreateSection(conn, { schoolId, classId: targetClassId, sectionName: body.sectionName! })
        );
      } else {
        const section = await queryOne<RowDataPacket>("SELECT id FROM sections WHERE id = ? AND class_id = ? AND school_id = ?",
          [body.sectionId || student.section_id, targetClassId, schoolId]);
        if (!section) return NextResponse.json({ error: "Select a matching class and section from your school." }, { status: 400 });
      }
    }

    const fields: string[] = [];
    const params: unknown[] = [];

    if (body.fullName !== undefined) { fields.push("full_name = ?"); params.push(body.fullName.trim()); }
    if (body.dob !== undefined) { fields.push("dob = ?"); params.push(body.dob); }
    if (body.gender !== undefined) { fields.push("gender = ?"); params.push(body.gender); }
    if (body.bloodGroup !== undefined) { fields.push("blood_group = ?"); params.push(body.bloodGroup); }
    if (body.address !== undefined) { fields.push("address = ?"); params.push(body.address); }
    if (body.classId !== undefined) { fields.push("class_id = ?"); params.push(body.classId); }
    if (resolvedSectionId !== undefined) { fields.push("section_id = ?"); params.push(resolvedSectionId); }
    if (body.rollNo !== undefined) { fields.push("roll_no = ?"); params.push(body.rollNo); }
    if (body.penNo !== undefined) { fields.push("pen_no = ?"); params.push(body.penNo); }
    if (body.status !== undefined) { fields.push("status = ?"); params.push(body.status); }

    if (fields.length === 0) {
      return NextResponse.json({ error: "No fields provided to update." }, { status: 400 });
    }

    params.push(id, schoolId);
    const res = await execute(`UPDATE students SET ${fields.join(", ")} WHERE id = ? AND school_id = ?`, params);
    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: body.status ? `student.status_${body.status}` : "student.updated",
      entityType: "student",
      entityId: id,
      summary: body.status ? `Changed student status to ${body.status}` : "Updated student profile",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid update." }, { status: 400 });
    return apiError(err);
  }
}
