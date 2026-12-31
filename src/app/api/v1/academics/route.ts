import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, withTransaction } from "@/lib/db";
import { newId } from "@/lib/format";
import { findOrCreateClass } from "@/lib/sections";
import { isoDate } from "@/lib/validation";

export async function GET() {
  try {
    const auth = await requireSchoolPerm("academics.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;

    const [academicYears, classes, sections, subjects, calendarDays, staffList] = await Promise.all([
      query<RowDataPacket>(
        `SELECT id, name, start_date, end_date, is_current FROM academic_years WHERE school_id = ? ORDER BY start_date DESC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT c.id, c.name, c.sort_order,
                (SELECT COUNT(*) FROM students st WHERE st.class_id = c.id AND st.status = 'active') AS student_count
         FROM classes c WHERE c.school_id = ? ORDER BY c.sort_order ASC, c.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT s.id, s.class_id, s.name, s.room_no, s.capacity, s.class_teacher_staff_id,
                c.name AS class_name, sf.full_name AS class_teacher_name,
                (SELECT COUNT(*) FROM students st WHERE st.section_id = s.id AND st.status = 'active') AS student_count
         FROM sections s
         INNER JOIN classes c ON c.id = s.class_id
         LEFT JOIN staff sf ON sf.id = s.class_teacher_staff_id
         WHERE s.school_id = ?
         ORDER BY c.sort_order ASC, s.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT id, name, code FROM subjects WHERE school_id = ? ORDER BY name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT id, day_date, day_type, title FROM school_calendar_days WHERE school_id = ? ORDER BY day_date ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT id, full_name, designation FROM staff WHERE school_id = ? AND status = 'active' ORDER BY full_name ASC`,
        [schoolId]
      ),
    ]);

    return NextResponse.json({ academicYears, classes, sections, subjects, calendarDays, staffList });
  } catch (err) {
    return apiError(err);
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_year"),
    name: z.string().min(3).max(40),
    startDate: isoDate,
    endDate: isoDate,
    isCurrent: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("create_class"),
    name: z.string().min(1).max(60),
    sortOrder: z.number().int().optional(),
  }),
  z.object({
    action: z.literal("create_section"),
    classId: z.string().uuid().optional(),
    className: z.string().trim().min(1).max(60).optional(),
    name: z.string().min(1).max(30),
    roomNo: z.string().max(30).optional(),
    capacity: z.number().int().positive().optional(),
    classTeacherStaffId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    action: z.literal("create_subject"),
    name: z.string().min(1).max(80),
    code: z.string().max(24).optional(),
  }),
  z.object({
    action: z.literal("create_holiday"),
    dayDate: isoDate,
    dayType: z.enum(["holiday", "event", "exam_day", "working_override"]).default("holiday"),
    title: z.string().min(2).max(140),
  }),
  z.object({
    action: z.literal("delete_holiday"),
    id: z.string().uuid(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("academics.manage");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = actionSchema.parse(await req.json());

    if (body.action === "create_year") {
      if (body.endDate < body.startDate) return NextResponse.json({ error: "End date must be on or after the start date." }, { status: 400 });
      const id = newId();
      await withTransaction(async conn => {
        if (body.isCurrent) await conn.execute("UPDATE academic_years SET is_current = 0 WHERE school_id = ?", [schoolId]);
        await conn.execute(
          `INSERT INTO academic_years (id, school_id, name, start_date, end_date, is_current) VALUES (?, ?, ?, ?, ?, ?)`,
          [id, schoolId, body.name.trim(), body.startDate, body.endDate, body.isCurrent ? 1 : 0]
        );
      });
      await logAudit({ schoolId, userId: ctx.userId, action: "academic.year_created", entityType: "academic_year", entityId: id, summary: `Added academic year ${body.name}` });
      return NextResponse.json({ id }, { status: 201 });
    }

    if (body.action === "create_class") {
      const id = newId();
      await execute(`INSERT INTO classes (id, school_id, name, sort_order) VALUES (?, ?, ?, ?)`, [
        id, schoolId, body.name.trim(), body.sortOrder ?? 10,
      ]);
      await logAudit({ schoolId, userId: ctx.userId, action: "academic.class_created", entityType: "class", entityId: id, summary: `Added class ${body.name}` });
      return NextResponse.json({ id }, { status: 201 });
    }

    if (body.action === "create_section") {
      if (!body.classId && !body.className) {
        return NextResponse.json({ error: "Enter a class name." }, { status: 400 });
      }
      if (body.classId) {
        const parent = await query<RowDataPacket>("SELECT id FROM classes WHERE id = ? AND school_id = ? LIMIT 1", [body.classId, schoolId]);
        if (!parent.length) return NextResponse.json({ error: "Select a class in your school." }, { status: 400 });
      }
      const id = newId();
      await withTransaction(async (conn) => {
        const resolvedClassId = body.classId
          ? body.classId
          : await findOrCreateClass(conn, { schoolId, className: body.className! });
        await conn.execute(
          `INSERT INTO sections (id, school_id, class_id, name, room_no, class_teacher_staff_id, capacity) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, schoolId, resolvedClassId, body.name.trim(), body.roomNo || null, body.classTeacherStaffId || null, body.capacity ?? 45]
        );
      });
      return NextResponse.json({ id }, { status: 201 });
    }

    if (body.action === "create_subject") {
      const id = newId();
      await execute(`INSERT INTO subjects (id, school_id, name, code) VALUES (?, ?, ?, ?)`, [
        id, schoolId, body.name.trim(), body.code?.trim() || null,
      ]);
      return NextResponse.json({ id }, { status: 201 });
    }

    if (body.action === "create_holiday") {
      const id = newId();
      await execute(
        `INSERT INTO school_calendar_days (id, school_id, day_date, day_type, title) VALUES (?, ?, ?, ?, ?)`,
        [id, schoolId, body.dayDate, body.dayType, body.title.trim()]
      );
      return NextResponse.json({ id }, { status: 201 });
    }

    await execute(`DELETE FROM school_calendar_days WHERE id = ? AND school_id = ?`, [body.id, schoolId]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
