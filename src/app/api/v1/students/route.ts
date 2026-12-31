import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { query, queryOne, withTransaction } from "@/lib/db";
import { newId, todayISO } from "@/lib/format";
import { findOrCreateClass, findOrCreateSection, verifyClassInSchool } from "@/lib/sections";
import { isoDate, optionalDate } from "@/lib/validation";

const createStudentSchema = z
  .object({
    admissionNo: z.string().min(1, "Admission number is required.").max(40),
    fullName: z.string().min(2, "Student name is required.").max(140),
    dob: optionalDate,
    gender: z.string().max(24).optional().nullable(),
    bloodGroup: z.string().max(10).optional().nullable(),
    address: z.string().max(400).optional().nullable(),
    admissionDate: isoDate.optional(),
    classId: z.string().uuid("Select a class.").optional(),
    className: z.string().trim().min(1, "Enter a class.").max(60, "Class name must be 60 characters or less.").optional(),
    sectionId: z.string().uuid("Select a section.").optional(),
    sectionName: z.string().trim().min(1, "Enter a section.").max(30, "Section name must be 30 characters or less.").optional(),
    rollNo: z.number().int().positive().optional().nullable(),
    penNo: z.string().max(40).optional().nullable(),
    guardianName: z.string().min(2, "Guardian name is required.").max(140),
    guardianPhone: z.string().min(6, "Guardian phone is required.").max(32),
    guardianEmail: z.string().email().optional().or(z.literal("")).nullable(),
    guardianRelation: z.string().max(40).optional(),
  })
  .refine((data) => Boolean(data.classId || data.className), {
    message: "Enter a class.",
    path: ["className"],
  })
  .refine((data) => Boolean(data.sectionId || data.sectionName), {
    message: "Enter a section.",
    path: ["sectionName"],
  });

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("students.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;

    const sp = req.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim();
    const classId = sp.get("classId") || "";
    const sectionId = sp.get("sectionId") || "";
    const status = sp.get("status") || "active";

    const where: string[] = ["st.school_id = ?"];
    const params: unknown[] = [schoolId];

    if (status !== "all") {
      where.push("st.status = ?");
      params.push(status);
    }
    if (classId) {
      where.push("st.class_id = ?");
      params.push(classId);
    }
    if (sectionId) {
      where.push("st.section_id = ?");
      params.push(sectionId);
    }
    if (q) {
      where.push("(st.full_name LIKE ? OR st.admission_no LIKE ? OR g.phone LIKE ? OR g.full_name LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const students = await query<RowDataPacket>(
      `SELECT st.id, st.admission_no, st.full_name, st.dob, st.gender, st.blood_group,
              st.admission_date, st.roll_no, st.pen_no, st.status, st.class_id, st.section_id,
              c.name AS class_name, sec.name AS section_name,
              g.full_name AS guardian_name, g.phone AS guardian_phone, sg.relationship
       FROM students st
       LEFT JOIN classes c ON c.id = st.class_id
       LEFT JOIN sections sec ON sec.id = st.section_id
       LEFT JOIN student_guardians sg ON sg.student_id = st.id AND sg.is_primary = 1
       LEFT JOIN guardians g ON g.id = sg.guardian_id
       WHERE ${where.join(" AND ")}
       ORDER BY c.sort_order ASC, sec.name ASC, st.roll_no ASC, st.full_name ASC`,
      params
    );

    return NextResponse.json({ students });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("students.create");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = createStudentSchema.parse(await req.json());
    if (body.dob && body.dob > todayISO()) {
      return NextResponse.json({ error: "Date of birth cannot be in the future." }, { status: 400 });
    }

    // Confirm class/section when UUIDs are supplied; free-text className/sectionName are auto-created inside the transaction.
    if (body.sectionId) {
      if (!body.classId) {
        return NextResponse.json({ error: "Select a matching class for the chosen section." }, { status: 400 });
      }
      const secRow = await queryOne<RowDataPacket>(
        `SELECT s.id FROM sections s WHERE s.id = ? AND s.class_id = ? AND s.school_id = ? LIMIT 1`,
        [body.sectionId, body.classId, schoolId]
      );
      if (!secRow) {
        return NextResponse.json({ error: "Selected class/section was not found in your school." }, { status: 400 });
      }
    } else if (body.classId && !(await verifyClassInSchool(schoolId, body.classId))) {
      return NextResponse.json({ error: "Selected class was not found in your school." }, { status: 400 });
    }

    const ayRow = await queryOne<RowDataPacket & { id: string }>(
      `SELECT id FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, start_date DESC LIMIT 1`,
      [schoolId]
    );

    const studentId = await withTransaction(async (conn) => {
      const sid = newId();
      const resolvedClassId = body.classId
        ? body.classId
        : await findOrCreateClass(conn, {
            schoolId,
            className: body.className!,
          });
      const resolvedSectionId = body.sectionId
        ? body.sectionId
        : await findOrCreateSection(conn, {
            schoolId,
            classId: resolvedClassId,
            sectionName: body.sectionName!,
          });
      await conn.execute(
        `INSERT INTO students (id, school_id, admission_no, full_name, dob, gender, blood_group, address, admission_date, class_id, section_id, roll_no, academic_year_id, pen_no, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          sid,
          schoolId,
          body.admissionNo.trim(),
          body.fullName.trim(),
          body.dob || null,
          body.gender || null,
          body.bloodGroup || null,
          body.address || null,
          body.admissionDate || todayISO(),
          resolvedClassId,
          resolvedSectionId,
          body.rollNo ?? null,
          ayRow?.id || null,
          body.penNo || null,
        ]
      );

      // Reuse existing guardian with same phone in this school so siblings link automatically!
      const [existingG] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM guardians WHERE school_id = ? AND phone = ? LIMIT 1`,
        [schoolId, body.guardianPhone.trim()]
      );
      let guardianId: string;
      if (existingG[0]) {
        guardianId = String(existingG[0].id);
      } else {
        guardianId = newId();
        await conn.execute(
          `INSERT INTO guardians (id, school_id, full_name, phone, email, address) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            guardianId,
            schoolId,
            body.guardianName.trim(),
            body.guardianPhone.trim(),
            body.guardianEmail || null,
            body.address || null,
          ]
        );
      }

      await conn.execute(
        `INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary, is_emergency) VALUES (?, ?, ?, 1, 1)`,
        [sid, guardianId, body.guardianRelation || "Parent"]
      );

      if (ayRow?.id) {
        await conn.execute(
          `INSERT INTO enrolments (id, school_id, student_id, academic_year_id, class_id, section_id, roll_no, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
          [newId(), schoolId, sid, ayRow.id, resolvedClassId, resolvedSectionId, body.rollNo ?? null]
        );
      }
      return sid;
    });

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "student.created",
      entityType: "student",
      entityId: studentId,
      summary: `Added student ${body.fullName.trim()} (${body.admissionNo.trim()})`,
    });

    return NextResponse.json({ id: studentId }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.errors[0]?.message || "Invalid student details." }, { status: 400 });
    }
    return apiError(err);
  }
}
