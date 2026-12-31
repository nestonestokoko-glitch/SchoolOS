import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { newId, todayISO } from "@/lib/format";

const rowSchema = z.object({
  admissionNo: z.string().min(1),
  fullName: z.string().min(2),
  className: z.string().min(1),
  sectionName: z.string().min(1),
  rollNo: z.number().int().positive().optional().nullable(),
  gender: z.string().optional().nullable(),
  guardianName: z.string().min(2),
  guardianPhone: z.string().min(6),
});

const importSchema = z.object({
  rows: z.array(rowSchema).min(1).max(500),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("students.create");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const { rows } = importSchema.parse(await req.json());

    let imported = 0;
    const skipped: string[] = [];

    await withTransaction(async (conn) => {
      const [ayRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, start_date DESC LIMIT 1`,
        [schoolId]
      );
      const ayId = ayRows[0]?.id || null;

      for (const r of rows) {
        const [dup] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM students WHERE school_id = ? AND admission_no = ? LIMIT 1`,
          [schoolId, r.admissionNo.trim()]
        );
        if (dup[0]) {
          skipped.push(`${r.admissionNo} (duplicate)`);
          continue;
        }

        // Find or create class & section
        let [clsRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM classes WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
          [schoolId, r.className.trim()]
        );
        let classId: string;
        if (clsRows[0]) {
          classId = String(clsRows[0].id);
        } else {
          classId = newId();
          await conn.execute(`INSERT INTO classes (id, school_id, name, sort_order) VALUES (?, ?, ?, 50)`, [
            classId, schoolId, r.className.trim(),
          ]);
        }

        let [secRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM sections WHERE school_id = ? AND class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
          [schoolId, classId, r.sectionName.trim()]
        );
        let sectionId: string;
        if (secRows[0]) {
          sectionId = String(secRows[0].id);
        } else {
          sectionId = newId();
          await conn.execute(`INSERT INTO sections (id, school_id, class_id, name) VALUES (?, ?, ?, ?)`, [
            sectionId, schoolId, classId, r.sectionName.trim(),
          ]);
        }

        const studentId = newId();
        await conn.execute(
          `INSERT INTO students (id, school_id, admission_no, full_name, gender, admission_date, class_id, section_id, roll_no, academic_year_id, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
          [studentId, schoolId, r.admissionNo.trim(), r.fullName.trim(), r.gender || null, todayISO(), classId, sectionId, r.rollNo ?? null, ayId]
        );

        const [gRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM guardians WHERE school_id = ? AND phone = ? LIMIT 1`,
          [schoolId, r.guardianPhone.trim()]
        );
        const guardianId = gRows[0] ? String(gRows[0].id) : newId();
        if (!gRows[0]) {
          await conn.execute(`INSERT INTO guardians (id, school_id, full_name, phone) VALUES (?, ?, ?, ?)`, [
            guardianId, schoolId, r.guardianName.trim(), r.guardianPhone.trim(),
          ]);
        }
        await conn.execute(
          `INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary, is_emergency) VALUES (?, ?, 'Parent', 1, 1)`,
          [studentId, guardianId]
        );
        if (ayId) {
          await conn.execute(
            `INSERT INTO enrolments (id, school_id, student_id, academic_year_id, class_id, section_id, roll_no, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
            [newId(), schoolId, studentId, ayId, classId, sectionId, r.rollNo ?? null]
          );
        }
        imported++;
      }
    });

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "student.csv_imported",
      entityType: "student",
      summary: `Imported ${imported} student(s) via CSV (${skipped.length} skipped)`,
    });

    return NextResponse.json({ imported, skipped });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid CSV rows." }, { status: 400 });
    return apiError(err);
  }
}
