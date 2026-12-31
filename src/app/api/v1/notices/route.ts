import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, query, queryOne, withTransaction } from "@/lib/db";
import { newId } from "@/lib/format";
import { noticeVisibility } from "@/lib/notice-visibility";

export async function GET() {
  try {
    const auth = await requireSchoolPerm("notices.view");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const visibility = noticeVisibility(ctx);

    const [notices, notifications, classes] = await Promise.all([
      query<RowDataPacket>(
        `SELECT n.id, n.title, n.body, n.audience, n.status, n.published_at,
                c.name AS target_class_name, u.full_name AS author_name
         FROM notices n
         LEFT JOIN classes c ON c.id = n.target_class_id
         LEFT JOIN users u ON u.id = n.published_by
         WHERE n.school_id = ? AND ${visibility.sql}
         ORDER BY n.published_at DESC, n.created_at DESC`,
        [schoolId, ...visibility.params]
      ),
      query<RowDataPacket>(
        `SELECT id, title, message, kind, is_read, created_at
         FROM notifications WHERE school_id = ? AND user_id = ?
         ORDER BY created_at DESC LIMIT 20`,
        [schoolId, ctx.userId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM classes WHERE school_id = ? ORDER BY sort_order ASC, name ASC`, [schoolId]),
    ]);

    return NextResponse.json({ notices, notifications, classes });
  } catch (err) {
    return apiError(err);
  }
}

const createNoticeSchema = z.object({
  title: z.string().min(3).max(180),
  body: z.string().min(5).max(3000),
  audience: z.enum(["all", "teachers", "parents", "students", "class"]),
  targetClassId: z.string().uuid().optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    if (raw?.action === "mark_read") {
      const auth = await requireSchoolPerm("notices.view");
      if (auth.error) return auth.error;
      await execute(`UPDATE notifications SET is_read = 1 WHERE school_id = ? AND user_id = ?`, [auth.schoolId, auth.ctx.userId]);
      return NextResponse.json({ ok: true });
    }

    const auth = await requireSchoolPerm("notices.publish");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = createNoticeSchema.parse(raw);
    if (body.audience === "class" && (!body.targetClassId || !await queryOne<RowDataPacket>(
      "SELECT id FROM classes WHERE id = ? AND school_id = ?", [body.targetClassId, schoolId]
    ))) return NextResponse.json({ error: "Choose a class from your school." }, { status: 400 });

    const noticeId = await withTransaction(async (conn) => {
      const id = newId();
      await conn.execute(
        `INSERT INTO notices (id, school_id, title, body, audience, target_class_id, status, published_by, published_at)
         VALUES (?, ?, ?, ?, ?, ?, 'published', ?, NOW())`,
        [id, schoolId, body.title.trim(), body.body.trim(), body.audience, body.audience === "class" ? body.targetClassId || null : null, ctx.userId]
      );

      // Fan out in-app notifications directly inside MySQL (zero external spam cost!)
      const roleFilter =
        body.audience === "teachers" ? "AND r.code = 'teacher'"
        : body.audience === "parents" ? "AND r.code = 'parent'"
        : body.audience === "students" ? "AND r.code = 'student'"
        : "";

      const [recipients] = body.audience === "class"
        ? await conn.execute<RowDataPacket[]>(
          `SELECT DISTINCT sm.user_id FROM school_memberships sm
           WHERE sm.school_id = ? AND sm.status = 'active' AND sm.user_id IN (
             SELECT st.user_id FROM students st WHERE st.school_id = ? AND st.class_id = ? AND st.status = 'active'
             UNION
             SELECT g.user_id FROM guardians g
               JOIN student_guardians sg ON sg.guardian_id = g.id
               JOIN students st ON st.id = sg.student_id AND st.school_id = g.school_id
               WHERE g.school_id = ? AND st.class_id = ? AND st.status = 'active'
             UNION
             SELECT sf.user_id FROM staff sf JOIN sections sec ON sec.class_teacher_staff_id = sf.id
               WHERE sf.school_id = ? AND sec.school_id = ? AND sec.class_id = ?
             UNION
             SELECT sf.user_id FROM staff sf JOIN timetable_entries te ON te.staff_id = sf.id
               JOIN sections sec ON sec.id = te.section_id AND sec.school_id = te.school_id
               WHERE sf.school_id = ? AND te.school_id = ? AND sec.class_id = ?
           )`,
          [schoolId, schoolId, body.targetClassId || "", schoolId, body.targetClassId || "",
            schoolId, schoolId, body.targetClassId || "", schoolId, schoolId, body.targetClassId || ""]
        )
        : await conn.execute<RowDataPacket[]>(
        `SELECT DISTINCT sm.user_id
         FROM school_memberships sm
         INNER JOIN membership_roles mr ON mr.membership_id = sm.id
         INNER JOIN roles r ON r.id = mr.role_id
         WHERE sm.school_id = ? AND sm.status = 'active' ${roleFilter}`,
        [schoolId]
        );
      for (const rec of recipients) {
        await conn.execute(
          `INSERT INTO notifications (id, school_id, user_id, title, message, kind, is_read)
           VALUES (?, ?, ?, ?, ?, 'notice', 0)`,
          [newId(), schoolId, rec.user_id, body.title.trim(), body.body.trim().slice(0, 300)]
        );
      }
      return id;
    });

    await logAudit({ schoolId, userId: ctx.userId, action: "notice.published", entityType: "notice", entityId: noticeId, summary: `Published notice "${body.title}" (${body.audience})` });
    return NextResponse.json({ id: noticeId }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid notice." }, { status: 400 });
    return apiError(err);
  }
}
