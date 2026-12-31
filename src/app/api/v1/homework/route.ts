import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne, withTransaction } from "@/lib/db";
import { newId } from "@/lib/format";
import { findOrCreateClass, findOrCreateSection, findOrCreateSubject, verifyClassInSchool } from "@/lib/sections";
import { isoDate } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("homework.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const sectionId = req.nextUrl.searchParams.get("sectionId") || "";

    const [items, classes, sections, subjects] = await Promise.all([
      query<RowDataPacket>(
        `SELECT h.id, h.title, h.instructions, h.due_date, h.created_at,
                c.name AS class_name, sec.name AS section_name, sub.name AS subject_name,
                u.full_name AS teacher_name
         FROM homework h
         INNER JOIN sections sec ON sec.id = h.section_id
         INNER JOIN classes c ON c.id = sec.class_id
         INNER JOIN subjects sub ON sub.id = h.subject_id
         LEFT JOIN users u ON u.id = h.created_by
         WHERE h.school_id = ? ${sectionId ? "AND h.section_id = ?" : ""}
         ORDER BY h.due_date DESC, h.created_at DESC`,
        sectionId ? [schoolId, sectionId] : [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM classes WHERE school_id = ? ORDER BY sort_order ASC, name ASC`, [schoolId]),
      query<RowDataPacket>(
        `SELECT s.id, s.class_id, s.name AS section_name, c.name AS class_name FROM sections s INNER JOIN classes c ON c.id = s.class_id WHERE s.school_id = ? ORDER BY c.sort_order ASC, s.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM subjects WHERE school_id = ? ORDER BY name ASC`, [schoolId]),
    ]);

    return NextResponse.json({ items, classes, sections, subjects });
  } catch (err) {
    return apiError(err);
  }
}

const createSchema = z
  .object({
    sectionId: z.string().uuid().optional(),
    classId: z.string().uuid().optional(),
    className: z.string().trim().min(1, "Enter a class.").max(60).optional(),
    sectionName: z.string().trim().min(1, "Enter a section.").max(30, "Section name must be 30 characters or less.").optional(),
    subjectId: z.string().uuid().optional(),
    subjectName: z.string().trim().min(1, "Enter a subject.").max(80).optional(),
    title: z.string().min(2).max(160),
    instructions: z.string().min(4).max(2000),
    dueDate: isoDate,
  })
  .refine((d) => Boolean(d.sectionId || ((d.classId || d.className) && d.sectionName)), {
    message: "Enter a class and section.",
    path: ["sectionName"],
  })
  .refine((d) => Boolean(d.subjectId || d.subjectName), {
    message: "Enter a subject.",
    path: ["subjectName"],
  });

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("homework.manage");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = createSchema.parse(await req.json());

    if (body.classId && !(await verifyClassInSchool(schoolId, body.classId))) {
      return NextResponse.json({ error: "Select a valid class from your school." }, { status: 400 });
    }

    const { resolvedSectionId, resolvedSubjectId } = await withTransaction(async (conn) => {
      let secId = body.sectionId || "";
      if (!secId) {
        const clsId = body.classId
          ? body.classId
          : await findOrCreateClass(conn, { schoolId, className: body.className! });
        secId = await findOrCreateSection(conn, { schoolId, classId: clsId, sectionName: body.sectionName! });
      }
      const subId = body.subjectId
        ? body.subjectId
        : await findOrCreateSubject(conn, { schoolId, subjectName: body.subjectName! });
      return { resolvedSectionId: secId, resolvedSubjectId: subId };
    });

    const selection = await queryOne<RowDataPacket>(
      `SELECT s.id FROM sections s JOIN subjects sub ON sub.school_id = s.school_id
       WHERE s.id = ? AND sub.id = ? AND s.school_id = ?`,
      [resolvedSectionId, resolvedSubjectId, schoolId]
    );
    if (!selection) return NextResponse.json({ error: "Select a section and subject from your school." }, { status: 400 });
    const id = newId();
    await execute(
      `INSERT INTO homework (id, school_id, section_id, subject_id, title, instructions, due_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, schoolId, resolvedSectionId, resolvedSubjectId, body.title.trim(), body.instructions.trim(), body.dueDate, ctx.userId]
    );
    await logAudit({ schoolId, userId: ctx.userId, action: "homework.created", entityType: "homework", entityId: id, summary: `Assigned homework "${body.title}"` });
    return NextResponse.json({ id, sectionId: resolvedSectionId }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
