import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { apiError, hasPerm, requireApiAuth } from "@/lib/auth";
import { query } from "@/lib/db";
import { noticeVisibility } from "@/lib/notice-visibility";

export async function GET() {
  try {
    const auth = await requireApiAuth();
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!ctx.schoolId) {
      return NextResponse.json({ error: "No school assigned." }, { status: 403 });
    }

    const isParent = hasPerm(ctx, "parent.portal");
    const isStudent = hasPerm(ctx, "student.portal");
    if (!isParent && !isStudent) {
      return NextResponse.json({ error: "Portal access is for parents and students." }, { status: 403 });
    }

    // Strict ownership filter: parents only see linked children; students only see themselves
    const children = isParent
      ? await query<RowDataPacket>(
          `SELECT st.id, st.admission_no, st.full_name, st.roll_no, st.section_id, st.class_id,
                  c.name AS class_name, sec.name AS section_name
           FROM guardians g
           INNER JOIN student_guardians sg ON sg.guardian_id = g.id
           INNER JOIN students st ON st.id = sg.student_id
           LEFT JOIN classes c ON c.id = st.class_id
           LEFT JOIN sections sec ON sec.id = st.section_id
           WHERE g.school_id = ? AND g.user_id = ?`,
          [ctx.schoolId, ctx.userId]
        )
      : await query<RowDataPacket>(
          `SELECT st.id, st.admission_no, st.full_name, st.roll_no, st.section_id, st.class_id,
                  c.name AS class_name, sec.name AS section_name
           FROM students st
           LEFT JOIN classes c ON c.id = st.class_id
           LEFT JOIN sections sec ON sec.id = st.section_id
           WHERE st.school_id = ? AND st.user_id = ?`,
          [ctx.schoolId, ctx.userId]
        );

    const enriched = await Promise.all(
      children.map(async (child) => {
        const [attendance, invoices, payments, homework, results, timetable] = await Promise.all([
          query<RowDataPacket>(
            `SELECT s.session_date, ar.status, ar.remark
             FROM attendance_records ar INNER JOIN attendance_sessions s ON s.id = ar.session_id
             WHERE ar.student_id = ? AND ar.school_id = ?
             ORDER BY s.session_date DESC LIMIT 20`,
            [child.id, ctx.schoolId]
          ),
          isParent
            ? query<RowDataPacket>(
                `SELECT id, invoice_no, billing_label, due_date, total_paise, paid_paise, (total_paise - paid_paise) AS balance_paise, status
                 FROM fee_invoices WHERE student_id = ? AND school_id = ? ORDER BY due_date DESC`,
                [child.id, ctx.schoolId]
              )
            : Promise.resolve([]),
          isParent
            ? query<RowDataPacket>(
                `SELECT id, receipt_no, amount_paise, paid_on, reference_note, status
                 FROM payments WHERE student_id = ? AND school_id = ? ORDER BY paid_on DESC`,
                [child.id, ctx.schoolId]
              )
            : Promise.resolve([]),
          child.section_id
            ? query<RowDataPacket>(
                `SELECT h.id, h.title, h.instructions, h.due_date, sub.name AS subject_name
                 FROM homework h INNER JOIN subjects sub ON sub.id = h.subject_id
                 WHERE h.section_id = ? AND h.school_id = ? ORDER BY h.due_date DESC LIMIT 10`,
                [child.section_id, ctx.schoolId]
              )
            : Promise.resolve([]),
          query<RowDataPacket>(
            `SELECT e.name AS exam_name, sub.name AS subject_name, es.max_marks, m.marks_obtained, m.is_absent
             FROM marks m
             INNER JOIN exam_subjects es ON es.id = m.exam_subject_id
             INNER JOIN exams e ON e.id = es.exam_id
             INNER JOIN subjects sub ON sub.id = es.subject_id
             WHERE m.student_id = ? AND m.school_id = ? AND e.status = 'published'
             ORDER BY e.created_at DESC, sub.name ASC`,
            [child.id, ctx.schoolId]
          ),
          child.section_id
            ? query<RowDataPacket>(
                `SELECT te.day_of_week, tp.label AS period_label, tp.start_time, tp.end_time,
                        sub.name AS subject_name, sf.full_name AS teacher_name
                 FROM timetable_entries te
                 INNER JOIN timetable_periods tp ON tp.id = te.period_id
                 INNER JOIN subjects sub ON sub.id = te.subject_id
                 LEFT JOIN staff sf ON sf.id = te.staff_id
                 WHERE te.section_id = ? AND te.school_id = ?
                 ORDER BY te.day_of_week ASC, tp.period_no ASC`,
                [child.section_id, ctx.schoolId]
              )
            : Promise.resolve([]),
        ]);
        return { child, attendance, invoices, payments, homework, results, timetable };
      })
    );

    const visibility = noticeVisibility(ctx);
    const notices = await query<RowDataPacket>(
      `SELECT n.id, n.title, n.body, n.audience, n.published_at
       FROM notices n WHERE n.school_id = ? AND n.status = 'published'
         AND ${visibility.sql}
       ORDER BY published_at DESC LIMIT 8`,
      [ctx.schoolId, ...visibility.params]
    );

    return NextResponse.json({ mode: isParent ? "parent" : "student", children: enriched, notices });
  } catch (err) {
    return apiError(err);
  }
}
