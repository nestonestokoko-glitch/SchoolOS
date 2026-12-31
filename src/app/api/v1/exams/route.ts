import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { optionalDate } from "@/lib/validation";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne, withTransaction } from "@/lib/db";
import { newId, parseGrade } from "@/lib/format";
import { findOrCreateClass } from "@/lib/sections";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("exams.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const examId = req.nextUrl.searchParams.get("examId") || "";

    const [exams, classes, subjects, grading] = await Promise.all([
      query<RowDataPacket>(
        `SELECT e.id, e.name, e.exam_type, e.start_date, e.end_date, e.status, e.class_id,
                c.name AS class_name,
                (SELECT COUNT(*) FROM exam_subjects es WHERE es.exam_id = e.id) AS subject_count
         FROM exams e INNER JOIN classes c ON c.id = e.class_id
         WHERE e.school_id = ?
         ORDER BY e.created_at DESC`,
        [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM classes WHERE school_id = ? ORDER BY sort_order ASC, name ASC`, [schoolId]),
      query<RowDataPacket>(`SELECT id, name, code FROM subjects WHERE school_id = ? ORDER BY name ASC`, [schoolId]),
      queryOne<RowDataPacket & { bands_json: string | { grade: string; min: number; label: string }[] }>(
        `SELECT bands_json FROM grading_schemes WHERE school_id = ? ORDER BY is_default DESC LIMIT 1`,
        [schoolId]
      ),
    ]);

    const bands =
      grading?.bands_json
        ? typeof grading.bands_json === "string"
          ? JSON.parse(grading.bands_json)
          : grading.bands_json
        : [];

    let detail: {
      exam: RowDataPacket | null;
      examSubjects: RowDataPacket[];
      students: RowDataPacket[];
      marks: RowDataPacket[];
      reportCards: unknown[];
    } | null = null;

    const targetId = examId || String(exams[0]?.id || "");
    if (targetId) {
      const exam = exams.find((e) => e.id === targetId) || null;
      if (exam) {
        const examSubjects = await query<RowDataPacket>(
          `SELECT es.id, es.subject_id, es.max_marks, es.pass_marks, sub.name AS subject_name
           FROM exam_subjects es INNER JOIN subjects sub ON sub.id = es.subject_id
           WHERE es.exam_id = ? AND es.school_id = ?
           ORDER BY sub.name ASC`,
          [targetId, schoolId]
        );
        const students = await query<RowDataPacket>(
          `SELECT st.id, st.admission_no, st.full_name, st.roll_no, sec.name AS section_name
           FROM students st LEFT JOIN sections sec ON sec.id = st.section_id
           WHERE st.school_id = ? AND st.class_id = ? AND st.status = 'active'
           ORDER BY sec.name ASC, st.roll_no ASC, st.full_name ASC`,
          [schoolId, exam.class_id]
        );
        const marks = await query<RowDataPacket>(
          `SELECT m.id, m.exam_subject_id, m.student_id, m.marks_obtained, m.is_absent, m.teacher_remark
           FROM marks m
           INNER JOIN exam_subjects es ON es.id = m.exam_subject_id
           WHERE es.exam_id = ? AND m.school_id = ?`,
          [targetId, schoolId]
        );

        const reportCards = students.map((st) => {
          const rows = examSubjects.map((es) => {
            const mk = marks.find((m) => m.exam_subject_id === es.id && m.student_id === st.id);
            return {
              subjectName: es.subject_name,
              maxMarks: Number(es.max_marks),
              obtained: mk && !mk.is_absent && mk.marks_obtained !== null ? Number(mk.marks_obtained) : null,
              isAbsent: Boolean(mk?.is_absent),
            };
          });
          const maxTotal = rows.reduce((s, r) => s + r.maxMarks, 0);
          const gotTotal = rows.reduce((s, r) => s + (r.obtained ?? 0), 0);
          const pct = maxTotal > 0 ? Math.round((gotTotal / maxTotal) * 1000) / 10 : 0;
          return {
            studentId: st.id,
            admissionNo: st.admission_no,
            fullName: st.full_name,
            rollNo: st.roll_no,
            sectionName: st.section_name,
            subjects: rows,
            maxTotal,
            gotTotal,
            percentage: pct,
            grade: parseGrade(pct, bands),
          };
        });

        detail = { exam, examSubjects, students, marks, reportCards };
      }
    }

    return NextResponse.json({ exams, classes, subjects, bands, detail });
  } catch (err) {
    return apiError(err);
  }
}

const examActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_exam"),
    name: z.string().min(2).max(100),
    classId: z.string().uuid().optional(),
    className: z.string().trim().min(1).max(60).optional(),
    examType: z.enum(["unit_test", "monthly_test", "half_yearly", "annual", "practical"]),
    startDate: optionalDate,
    subjectIds: z.array(z.string().uuid()).min(1, "Select at least one subject."),
    maxMarks: z.number().int().positive().max(1000).default(100),
  }),
  z.object({
    action: z.literal("save_marks"),
    examSubjectId: z.string().uuid(),
    entries: z.array(
      z.object({
        studentId: z.string().uuid(),
        marksObtained: z.number().min(0).max(1000).nullable(),
        isAbsent: z.boolean().optional(),
        remark: z.string().max(180).optional().nullable(),
      })
    ).min(1),
  }),
  z.object({
    action: z.literal("set_status"),
    examId: z.string().uuid(),
    status: z.enum(["draft", "approved", "published"]),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const body = examActionSchema.parse(raw);

    if (body.action === "save_marks") {
      const auth = await requireSchoolPerm("marks.enter");
      if (auth.error) return auth.error;
      const { ctx, schoolId } = auth;
      const subject = await queryOne<RowDataPacket>(
        `SELECT es.max_marks, e.class_id FROM exam_subjects es JOIN exams e ON e.id = es.exam_id
         WHERE es.id = ? AND es.school_id = ? AND e.school_id = ?`,
        [body.examSubjectId, schoolId, schoolId]
      );
      const ids = [...new Set(body.entries.map(e => e.studentId))];
      if (!subject || ids.length !== body.entries.length ||
          body.entries.some(e => !e.isAbsent && e.marksObtained !== null && e.marksObtained > Number(subject.max_marks))) {
        return NextResponse.json({ error: "Select a valid exam subject and enter marks within its maximum." }, { status: 400 });
      }
      const count = await queryOne<RowDataPacket>(
        `SELECT COUNT(*) AS total FROM students WHERE school_id = ? AND class_id = ? AND status = 'active'
         AND id IN (${ids.map(() => "?").join(",")})`, [schoolId, subject.class_id, ...ids]
      );
      if (Number(count?.total) !== ids.length) {
        return NextResponse.json({ error: "Marks must belong to active students in the exam class." }, { status: 400 });
      }

      await withTransaction(async (conn) => {
        for (const e of body.entries) {
          await conn.execute(
            `INSERT INTO marks (id, school_id, exam_subject_id, student_id, marks_obtained, is_absent, teacher_remark, entered_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               marks_obtained = VALUES(marks_obtained),
               is_absent = VALUES(is_absent),
               teacher_remark = VALUES(teacher_remark),
               entered_by = VALUES(entered_by)`,
            [newId(), schoolId, body.examSubjectId, e.studentId, e.isAbsent ? null : e.marksObtained, e.isAbsent ? 1 : 0, e.remark || null, ctx.userId]
          );
        }
      });
      await logAudit({ schoolId, userId: ctx.userId, action: "exam.marks_saved", entityType: "exam_subject", entityId: body.examSubjectId, summary: `Saved marks for ${body.entries.length} student(s)` });
      return NextResponse.json({ ok: true });
    }

    const auth = await requireSchoolPerm("results.publish");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;

    if (body.action === "create_exam") {
      if (!body.classId && !body.className) {
        return NextResponse.json({ error: "Enter a class name." }, { status: 400 });
      }
      if (body.classId) {
        const classRow = await queryOne<RowDataPacket>("SELECT id FROM classes WHERE id = ? AND school_id = ?", [body.classId, schoolId]);
        if (!classRow) {
          return NextResponse.json({ error: "Select a class and subjects from your school." }, { status: 400 });
        }
      }
      const subjects = [...new Set(body.subjectIds)];
      const subjectCount = await queryOne<RowDataPacket>(
        `SELECT COUNT(*) AS total FROM subjects WHERE school_id = ? AND id IN (${subjects.map(() => "?").join(",")})`,
        [schoolId, ...subjects]
      );
      if (Number(subjectCount?.total) !== subjects.length) {
        return NextResponse.json({ error: "Select a class and subjects from your school." }, { status: 400 });
      }
      const ay = await queryOne<RowDataPacket & { id: string }>(
        `SELECT id FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, start_date DESC LIMIT 1`,
        [schoolId]
      );
      if (!ay) return NextResponse.json({ error: "Create an academic year first." }, { status: 400 });

      const examId = await withTransaction(async (conn) => {
        const resolvedClassId = body.classId
          ? body.classId
          : await findOrCreateClass(conn, { schoolId, className: body.className! });
        const eid = newId();
        await conn.execute(
          `INSERT INTO exams (id, school_id, academic_year_id, class_id, name, exam_type, start_date, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'draft')`,
          [eid, schoolId, ay.id, resolvedClassId, body.name.trim(), body.examType, body.startDate || null]
        );
        for (const subId of body.subjectIds) {
          await conn.execute(
            `INSERT IGNORE INTO exam_subjects (id, school_id, exam_id, subject_id, max_marks, pass_marks)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [newId(), schoolId, eid, subId, body.maxMarks, Math.round(body.maxMarks * 0.33)]
          );
        }
        return eid;
      });
      await logAudit({ schoolId, userId: ctx.userId, action: "exam.created", entityType: "exam", entityId: examId, summary: `Created exam "${body.name}"` });
      return NextResponse.json({ id: examId }, { status: 201 });
    }

    await execute(`UPDATE exams SET status = ? WHERE id = ? AND school_id = ?`, [body.status, body.examId, schoolId]);
    await logAudit({ schoolId, userId: ctx.userId, action: `exam.${body.status}`, entityType: "exam", entityId: body.examId, summary: `Updated exam status to ${body.status}` });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
