import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne } from "@/lib/db";
import { newId } from "@/lib/format";
import { isoDate } from "@/lib/validation";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("homework.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const sectionId = req.nextUrl.searchParams.get("sectionId") || "";

    const [items, sections, subjects] = await Promise.all([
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
      query<RowDataPacket>(
        `SELECT s.id, s.name AS section_name, c.name AS class_name FROM sections s INNER JOIN classes c ON c.id = s.class_id WHERE s.school_id = ? ORDER BY c.sort_order ASC, s.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM subjects WHERE school_id = ? ORDER BY name ASC`, [schoolId]),
    ]);

    return NextResponse.json({ items, sections, subjects });
  } catch (err) {
    return apiError(err);
  }
}

const createSchema = z.object({
  sectionId: z.string().uuid(),
  subjectId: z.string().uuid(),
  title: z.string().min(2).max(160),
  instructions: z.string().min(4).max(2000),
  dueDate: isoDate,
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("homework.manage");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = createSchema.parse(await req.json());
    const selection = await queryOne<RowDataPacket>(
      `SELECT s.id FROM sections s JOIN subjects sub ON sub.school_id = s.school_id
       WHERE s.id = ? AND sub.id = ? AND s.school_id = ?`,
      [body.sectionId, body.subjectId, schoolId]
    );
    if (!selection) return NextResponse.json({ error: "Select a section and subject from your school." }, { status: 400 });
    const id = newId();
    await execute(
      `INSERT INTO homework (id, school_id, section_id, subject_id, title, instructions, due_date, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, schoolId, body.sectionId, body.subjectId, body.title.trim(), body.instructions.trim(), body.dueDate, ctx.userId]
    );
    await logAudit({ schoolId, userId: ctx.userId, action: "homework.created", entityType: "homework", entityId: id, summary: `Assigned homework "${body.title}"` });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
