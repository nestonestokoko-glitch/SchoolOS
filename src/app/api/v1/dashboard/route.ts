import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { apiError, hasPerm, requireSchoolPerm } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { todayISO } from "@/lib/format";
import { noticeVisibility } from "@/lib/notice-visibility";

export async function GET() {
  try {
    const auth = await requireSchoolPerm("dashboard.view");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const today = todayISO();

    const canSeeFees = hasPerm(ctx, "fees.view");
    const canSeeStudents = hasPerm(ctx, "students.view");

    const studentCount = canSeeStudents
      ? await queryOne<RowDataPacket & { total: number }>(
          `SELECT COUNT(*) AS total FROM students WHERE school_id = ? AND status = 'active'`,
          [schoolId]
        )
      : null;

    const staffCount = await queryOne<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total FROM staff WHERE school_id = ? AND status = 'active'`,
      [schoolId]
    );

    const classCount = await queryOne<RowDataPacket & { total: number }>(
      `SELECT COUNT(*) AS total FROM classes WHERE school_id = ?`,
      [schoolId]
    );

    const todayAtt = await queryOne<
      RowDataPacket & { total: number; present_cnt: number; absent_cnt: number; late_cnt: number }
    >(
      `SELECT COUNT(ar.id) AS total,
              SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_cnt,
              SUM(CASE WHEN ar.status = 'absent' THEN 1 ELSE 0 END) AS absent_cnt,
              SUM(CASE WHEN ar.status = 'late' THEN 1 ELSE 0 END) AS late_cnt
       FROM attendance_sessions s
       INNER JOIN attendance_records ar ON ar.session_id = s.id
       WHERE s.school_id = ? AND s.session_date = ?`,
      [schoolId, today]
    );

    let feeSummary: {
      todayCollectionPaise: number;
      monthCollectionPaise: number;
      outstandingPaise: number;
      recentPayments: RowDataPacket[];
    } | null = null;

    if (canSeeFees) {
      const monthStart = `${today.slice(0, 7)}-01`;
      const colToday = await queryOne<RowDataPacket & { total: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS total
         FROM payments WHERE school_id = ? AND status = 'completed' AND paid_on = ?`,
        [schoolId, today]
      );
      const colMonth = await queryOne<RowDataPacket & { total: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS total
         FROM payments WHERE school_id = ? AND status = 'completed' AND paid_on >= ?`,
        [schoolId, monthStart]
      );
      const outRow = await queryOne<RowDataPacket & { total: number }>(
        `SELECT COALESCE(SUM(total_paise - paid_paise), 0) AS total
         FROM fee_invoices WHERE school_id = ? AND status IN ('unpaid','partial')`,
        [schoolId]
      );
      const recentPayments = await query<RowDataPacket>(
        `SELECT p.id, p.receipt_no, p.amount_paise, p.paid_on, p.reference_note, p.status,
                st.full_name AS student_name, st.admission_no
         FROM payments p
         INNER JOIN students st ON st.id = p.student_id
         WHERE p.school_id = ?
         ORDER BY p.created_at DESC
         LIMIT 6`,
        [schoolId]
      );
      feeSummary = {
        todayCollectionPaise: Number(colToday?.total ?? 0),
        monthCollectionPaise: Number(colMonth?.total ?? 0),
        outstandingPaise: Number(outRow?.total ?? 0),
        recentPayments,
      };
    }

    const recentStudents = canSeeStudents
      ? await query<RowDataPacket>(
          `SELECT st.id, st.admission_no, st.full_name, st.admission_date,
                  c.name AS class_name, sec.name AS section_name
           FROM students st
           LEFT JOIN classes c ON c.id = st.class_id
           LEFT JOIN sections sec ON sec.id = st.section_id
           WHERE st.school_id = ? AND st.status = 'active'
           ORDER BY st.created_at DESC
           LIMIT 5`,
          [schoolId]
        )
      : [];

    const visibility = noticeVisibility(ctx);
    const recentNotices = await query<RowDataPacket>(
      `SELECT n.id, n.title, n.audience, n.published_at, n.body
       FROM notices n
       WHERE n.school_id = ? AND n.status = 'published' AND ${visibility.sql}
       ORDER BY published_at DESC
       LIMIT 4`,
      [schoolId, ...visibility.params]
    );

    const classBreakdown = canSeeStudents
      ? await query<RowDataPacket>(
          `SELECT c.name AS class_name, COUNT(st.id) AS student_count
           FROM classes c
           LEFT JOIN students st ON st.class_id = c.id AND st.status = 'active'
           WHERE c.school_id = ?
           GROUP BY c.id, c.name, c.sort_order
           ORDER BY c.sort_order ASC, c.name ASC`,
          [schoolId]
        )
      : [];

    return NextResponse.json({
      today,
      stats: {
        activeStudents: studentCount ? Number(studentCount.total) : null,
        activeStaff: Number(staffCount?.total ?? 0),
        totalClasses: Number(classCount?.total ?? 0),
        attendanceToday: {
          total: Number(todayAtt?.total ?? 0),
          present: Number(todayAtt?.present_cnt ?? 0),
          absent: Number(todayAtt?.absent_cnt ?? 0),
          late: Number(todayAtt?.late_cnt ?? 0),
        },
      },
      fees: feeSummary,
      recentStudents,
      recentNotices,
      classBreakdown,
    });
  } catch (err) {
    return apiError(err);
  }
}
