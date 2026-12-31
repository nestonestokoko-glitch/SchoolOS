import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne } from "@/lib/db";
import { newId } from "@/lib/format";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("timetable.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const sectionId = req.nextUrl.searchParams.get("sectionId") || "";

    const [periods, sections, subjects, staff, entries] = await Promise.all([
      query<RowDataPacket>(`SELECT id, period_no, label, start_time, end_time FROM timetable_periods WHERE school_id = ? ORDER BY period_no ASC`, [schoolId]),
      query<RowDataPacket>(
        `SELECT s.id, s.name AS section_name, c.name AS class_name FROM sections s INNER JOIN classes c ON c.id = s.class_id WHERE s.school_id = ? ORDER BY c.sort_order ASC, s.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM subjects WHERE school_id = ? ORDER BY name ASC`, [schoolId]),
      query<RowDataPacket>(`SELECT id, full_name FROM staff WHERE school_id = ? AND status = 'active' ORDER BY full_name ASC`, [schoolId]),
      query<RowDataPacket>(
        `SELECT te.id, te.section_id, te.day_of_week, te.period_id, te.subject_id, te.staff_id, te.room_no,
                sub.name AS subject_name, sf.full_name AS teacher_name,
                c.name AS class_name, sec.name AS section_name
         FROM timetable_entries te
         INNER JOIN subjects sub ON sub.id = te.subject_id
         INNER JOIN sections sec ON sec.id = te.section_id
         INNER JOIN classes c ON c.id = sec.class_id
         LEFT JOIN staff sf ON sf.id = te.staff_id
         WHERE te.school_id = ? ${sectionId ? "AND te.section_id = ?" : ""}`,
        sectionId ? [schoolId, sectionId] : [schoolId]
      ),
    ]);

    return NextResponse.json({
      periods,
      sections,
      subjects,
      staff,
      entries,
      sectionId: sectionId || String(sections[0]?.id || ""),
    });
  } catch (err) {
    return apiError(err);
  }
}

const slotSchema = z.object({
  sectionId: z.string().uuid(),
  dayOfWeek: z.number().int().min(1).max(6),
  periodId: z.string().uuid(),
  subjectId: z.string().uuid(),
  staffId: z.string().uuid().optional().nullable(),
  roomNo: z.string().max(30).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("timetable.manage");
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const body = slotSchema.parse(await req.json());
    const selection = await queryOne<RowDataPacket>(
      `SELECT s.id FROM sections s
       JOIN timetable_periods p ON p.school_id = s.school_id
       JOIN subjects sub ON sub.school_id = s.school_id
       WHERE s.id = ? AND p.id = ? AND sub.id = ? AND s.school_id = ?`,
      [body.sectionId, body.periodId, body.subjectId, schoolId]
    );
    if (!selection) return NextResponse.json({ error: "Select a section, period and subject from your school." }, { status: 400 });
    if (body.staffId && !await queryOne<RowDataPacket>(
      "SELECT id FROM staff WHERE id = ? AND school_id = ? AND status = 'active'", [body.staffId, schoolId]
    )) return NextResponse.json({ error: "Select an active teacher from your school." }, { status: 400 });

    // Live teacher double-booking conflict check!
    if (body.staffId) {
      const conflict = await queryOne<RowDataPacket & { class_name: string; section_name: string }>(
        `SELECT c.name AS class_name, sec.name AS section_name
         FROM timetable_entries te
         INNER JOIN sections sec ON sec.id = te.section_id
         INNER JOIN classes c ON c.id = sec.class_id
         WHERE te.school_id = ? AND te.staff_id = ? AND te.day_of_week = ? AND te.period_id = ? AND te.section_id <> ?
         LIMIT 1`,
        [schoolId, body.staffId, body.dayOfWeek, body.periodId, body.sectionId]
      );
      if (conflict) {
        return NextResponse.json(
          { error: `Scheduling conflict: this teacher is already assigned to ${conflict.class_name} ${conflict.section_name} during this period.` },
          { status: 409 }
        );
      }
    }

    await execute(
      `INSERT INTO timetable_entries (id, school_id, section_id, day_of_week, period_id, subject_id, staff_id, room_no)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         subject_id = VALUES(subject_id),
         staff_id = VALUES(staff_id),
         room_no = VALUES(room_no)`,
      [newId(), schoolId, body.sectionId, body.dayOfWeek, body.periodId, body.subjectId, body.staffId || null, body.roomNo || null]
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid slot." }, { status: 400 });
    return apiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("timetable.manage");
    if (auth.error) return auth.error;
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "Slot id required." }, { status: 400 });
    await execute(`DELETE FROM timetable_entries WHERE id = ? AND school_id = ?`, [id, auth.schoolId]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return apiError(err);
  }
}
