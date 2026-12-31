import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { apiError, requireSchoolPerm } from "@/lib/auth";
import { query } from "@/lib/db";

export async function GET() {
  try {
    // Student staff may manage admissions without access to the Academics module.
    const view = await requireSchoolPerm("students.view");
    const auth = view.error ? await requireSchoolPerm("students.create") : view;
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const [classes, sections] = await Promise.all([
      query<RowDataPacket>("SELECT id, name FROM classes WHERE school_id = ? ORDER BY sort_order, name", [schoolId]),
      query<RowDataPacket>(
        `SELECT s.id, s.class_id, s.name FROM sections s
         INNER JOIN classes c ON c.id = s.class_id AND c.school_id = s.school_id
         WHERE s.school_id = ? ORDER BY c.sort_order, c.name, s.name`,
        [schoolId]
      ),
    ]);
    return NextResponse.json({ classes, sections });
  } catch (err) {
    return apiError(err);
  }
}
