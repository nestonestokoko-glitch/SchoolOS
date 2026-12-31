import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { query, queryOne, withTransaction } from "@/lib/db";
import { newId, todayISO } from "@/lib/format";
import { findSectionByName } from "@/lib/sections";
import { isoDate, isoMonth } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("attendance.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;

    const sp = req.nextUrl.searchParams;
    const mode = sp.get("mode") || "daily";
    const classId = sp.get("classId") || "";
    const sectionName = (sp.get("sectionName") || "").trim();
    const rawSectionId = sp.get("sectionId") || "";
    const date = sp.get("date") || todayISO();
    const month = sp.get("month") || todayISO().slice(0, 7);
    if (!isoDate.safeParse(date).success || !isoMonth.safeParse(month).success) {
      return NextResponse.json({ error: "Enter a valid date or month." }, { status: 400 });
    }

    const [classes, sections] = await Promise.all([
      query<RowDataPacket>(
        `SELECT id, name FROM classes WHERE school_id = ? ORDER BY sort_order ASC, name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT s.id, s.name AS section_name, c.name AS class_name, c.id AS class_id
         FROM sections s INNER JOIN classes c ON c.id = s.class_id
         WHERE s.school_id = ? ORDER BY c.sort_order ASC, s.name ASC`,
        [schoolId]
      ),
    ]);

    const explicitSectionQuery = Boolean(rawSectionId || sectionName);
    let sectionId = rawSectionId;
    if (!sectionId && classId && sectionName) {
      const matched = await findSectionByName(schoolId, classId, sectionName);
      sectionId = matched?.id || "";
    }

    if (mode === "summary") {
      const likeMonth = `${month}-%`;
      const summaryWhere: string[] = ["st.school_id = ?", "st.status = 'active'"];
      const summaryParams: unknown[] = [likeMonth, schoolId];
      if (sectionId) {
        summaryWhere.push("st.section_id = ?");
        summaryParams.push(sectionId);
      } else if (sectionName) {
        summaryWhere.push("1 = 0");
      } else if (classId) {
        summaryWhere.push("st.class_id = ?");
        summaryParams.push(classId);
      }
      const summary = await query<RowDataPacket>(
        `SELECT st.id AS student_id, st.admission_no, st.full_name, st.roll_no,
                c.name AS class_name, sec.name AS section_name,
                COUNT(s.id) AS marked_days,
                SUM(CASE WHEN s.id IS NOT NULL AND ar.status = 'present' THEN 1 ELSE 0 END) AS present_days,
                SUM(CASE WHEN s.id IS NOT NULL AND ar.status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
                SUM(CASE WHEN s.id IS NOT NULL AND ar.status = 'late' THEN 1 ELSE 0 END) AS late_days,
                SUM(CASE WHEN s.id IS NOT NULL AND ar.status = 'excused' THEN 1 ELSE 0 END) AS excused_days
         FROM students st
         LEFT JOIN classes c ON c.id = st.class_id
         LEFT JOIN sections sec ON sec.id = st.section_id
         LEFT JOIN attendance_records ar ON ar.student_id = st.id AND ar.school_id = st.school_id
         LEFT JOIN attendance_sessions s ON s.id = ar.session_id AND s.session_date LIKE ?
         WHERE ${summaryWhere.join(" AND ")}
         GROUP BY st.id, st.admission_no, st.full_name, st.roll_no, c.name, sec.name
         ORDER BY c.sort_order ASC, sec.name ASC, st.roll_no ASC, st.full_name ASC`,
        summaryParams
      );
      return NextResponse.json({ classes, sections, summary, month });
    }

    const activeSectionId = sectionId || (explicitSectionQuery ? "" : String(sections[0]?.id || ""));
    if (!activeSectionId) {
      return NextResponse.json({ classes, sections, sectionId: "", students: [], session: null, holiday: null, date });
    }

    const holiday = await queryOne<RowDataPacket>(
      `SELECT title, day_type FROM school_calendar_days WHERE school_id = ? AND day_date = ? AND day_type = 'holiday' LIMIT 1`,
      [schoolId, date]
    );

    const session = await queryOne<RowDataPacket>(
      `SELECT id, session_date, notes, submitted_at FROM attendance_sessions
       WHERE school_id = ? AND section_id = ? AND session_date = ? LIMIT 1`,
      [schoolId, activeSectionId, date]
    );

    const students = await query<RowDataPacket>(
      `SELECT st.id, st.admission_no, st.full_name, st.roll_no,
              ar.id AS record_id, ar.status AS attendance_status, ar.remark
       FROM students st
       LEFT JOIN attendance_records ar ON ar.student_id = st.id AND ar.session_id = ?
       WHERE st.school_id = ? AND st.section_id = ? AND st.status = 'active'
       ORDER BY st.roll_no ASC, st.full_name ASC`,
      [session?.id || "", schoolId, activeSectionId]
    );

    const logs = session?.id
      ? await query<RowDataPacket>(
          `SELECT l.old_status, l.new_status, l.reason, l.changed_at,
                  st.full_name AS student_name, u.full_name AS changed_by_name
           FROM attendance_change_logs l
           INNER JOIN attendance_records ar ON ar.id = l.record_id
           INNER JOIN students st ON st.id = ar.student_id
           LEFT JOIN users u ON u.id = l.changed_by
           WHERE ar.session_id = ? AND l.school_id = ?
           ORDER BY l.changed_at DESC`,
          [session.id, schoolId]
        )
      : [];

    return NextResponse.json({ classes, sections, sectionId: activeSectionId, date, holiday, session, students, logs });
  } catch (err) {
    return apiError(err);
  }
}

const submitSchema = z.object({
  sectionId: z.string().uuid(),
  date: isoDate,
  notes: z.string().max(255).optional(),
  records: z.array(
    z.object({
      studentId: z.string().uuid(),
      status: z.enum(["present", "absent", "late", "excused"]),
      remark: z.string().max(180).optional().nullable(),
    })
  ).min(1),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("attendance.take");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = submitSchema.parse(await req.json());
    const ids = [...new Set(body.records.map(r => r.studentId))];
    const section = await queryOne<RowDataPacket>(
      "SELECT id FROM sections WHERE id = ? AND school_id = ?", [body.sectionId, schoolId]
    );
    const matching = await queryOne<RowDataPacket>(
      `SELECT COUNT(*) AS total FROM students WHERE school_id = ? AND section_id = ? AND status = 'active' AND id IN (${ids.map(() => "?").join(",")})`,
      [schoolId, body.sectionId, ...ids]
    );
    if (!section || ids.length !== body.records.length || Number(matching?.total) !== ids.length) {
      return NextResponse.json({ error: "Select active students from the chosen school section once each." }, { status: 400 });
    }

    // Block ordinary attendance on configured holidays
    const holiday = await queryOne<RowDataPacket>(
      `SELECT title FROM school_calendar_days WHERE school_id = ? AND day_date = ? AND day_type = 'holiday' LIMIT 1`,
      [schoolId, body.date]
    );
    if (holiday) {
      return NextResponse.json(
        { error: `Cannot submit regular attendance on a holiday (${holiday.title}).` },
        { status: 400 }
      );
    }

    const existing = await queryOne<RowDataPacket>(
      `SELECT id FROM attendance_sessions WHERE school_id = ? AND section_id = ? AND session_date = ? LIMIT 1`,
      [schoolId, body.sectionId, body.date]
    );
    if (existing) {
      return NextResponse.json(
        { error: "Attendance for this section and date is already submitted. Use Corrections with a reason to modify an entry." },
        { status: 409 }
      );
    }

    const sessionId = await withTransaction(async (conn) => {
      const sid = newId();
      await conn.execute(
        `INSERT INTO attendance_sessions (id, school_id, section_id, session_date, submitted_by, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sid, schoolId, body.sectionId, body.date, ctx.userId, body.notes || null]
      );
      for (const r of body.records) {
        await conn.execute(
          `INSERT INTO attendance_records (id, school_id, session_id, student_id, status, remark)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [newId(), schoolId, sid, r.studentId, r.status, r.remark || null]
        );
      }
      return sid;
    });

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "attendance.submitted",
      entityType: "attendance_session",
      entityId: sessionId,
      summary: `Submitted attendance for ${body.records.length} student(s) on ${body.date}`,
    });

    return NextResponse.json({ id: sessionId }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid attendance payload." }, { status: 400 });
    return apiError(err);
  }
}
