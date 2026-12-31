import { hasPerm, type SessionContext } from "./auth";

// SQL predicate for queries using the notices alias "n".
export function noticeVisibility(ctx: SessionContext): { sql: string; params: unknown[] } {
  if (hasPerm(ctx, "notices.publish")) return { sql: "1 = 1", params: [] };
  const roles = new Set(ctx.roles.map(r => r.code));
  const audiences = ["all"];
  if (roles.has("teacher")) audiences.push("teachers");
  if (roles.has("parent")) audiences.push("parents");
  if (roles.has("student")) audiences.push("students");
  return {
    sql: `(n.audience IN (${audiences.map(() => "?").join(",")}) OR
      (n.audience = 'class' AND n.target_class_id IN (
        SELECT st.class_id FROM students st WHERE st.school_id = n.school_id AND st.user_id = ?
        UNION
        SELECT st.class_id FROM guardians g
          JOIN student_guardians sg ON sg.guardian_id = g.id
          JOIN students st ON st.id = sg.student_id AND st.school_id = g.school_id
          WHERE g.school_id = n.school_id AND g.user_id = ?
        UNION
        SELECT sec.class_id FROM staff sf JOIN sections sec ON sec.class_teacher_staff_id = sf.id
          WHERE sf.school_id = n.school_id AND sec.school_id = n.school_id AND sf.user_id = ?
        UNION
        SELECT sec.class_id FROM staff sf JOIN timetable_entries te ON te.staff_id = sf.id
          JOIN sections sec ON sec.id = te.section_id AND sec.school_id = te.school_id
          WHERE sf.school_id = n.school_id AND te.school_id = n.school_id AND sf.user_id = ?
      )))`,
    params: [...audiences, ctx.userId, ctx.userId, ctx.userId, ctx.userId],
  };
}
