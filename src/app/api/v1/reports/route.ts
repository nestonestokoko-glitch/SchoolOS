import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { apiError, hasPerm, requireSchoolPerm } from "@/lib/auth";
import { query } from "@/lib/db";
import { buildCsv, todayISO } from "@/lib/format";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("reports.export");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;

    const type = req.nextUrl.searchParams.get("type") || "students";
    const format = req.nextUrl.searchParams.get("format") || "json";
    const date = req.nextUrl.searchParams.get("date") || todayISO();

    let title = "";
    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (type === "students") {
      title = "Student Roster Report";
      const data = await query<RowDataPacket>(
        `SELECT st.admission_no, st.full_name, c.name AS class_name, sec.name AS section_name,
                st.roll_no, st.gender, st.status, g.full_name AS guardian_name, g.phone AS guardian_phone
         FROM students st
         LEFT JOIN classes c ON c.id = st.class_id
         LEFT JOIN sections sec ON sec.id = st.section_id
         LEFT JOIN student_guardians sg ON sg.student_id = st.id AND sg.is_primary = 1
         LEFT JOIN guardians g ON g.id = sg.guardian_id
         WHERE st.school_id = ?
         ORDER BY c.sort_order ASC, sec.name ASC, st.roll_no ASC`,
        [schoolId]
      );
      headers = ["Admission No", "Student Name", "Class", "Section", "Roll", "Gender", "Status", "Guardian", "Guardian Phone"];
      rows = data.map((d) => [d.admission_no, d.full_name, d.class_name, d.section_name, d.roll_no, d.gender, d.status, d.guardian_name, d.guardian_phone]);
    } else if (type === "attendance") {
      title = "Attendance Percentage Report";
      const data = await query<RowDataPacket>(
        `SELECT st.admission_no, st.full_name, c.name AS class_name, sec.name AS section_name,
                COUNT(ar.id) AS total_days,
                SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_days,
                SUM(CASE WHEN ar.status = 'absent' THEN 1 ELSE 0 END) AS absent_days,
                SUM(CASE WHEN ar.status = 'late' THEN 1 ELSE 0 END) AS late_days
         FROM students st
         LEFT JOIN classes c ON c.id = st.class_id
         LEFT JOIN sections sec ON sec.id = st.section_id
         LEFT JOIN attendance_records ar ON ar.student_id = st.id AND ar.school_id = st.school_id
         WHERE st.school_id = ? AND st.status = 'active'
         GROUP BY st.id, st.admission_no, st.full_name, c.name, sec.name
         ORDER BY c.sort_order ASC, st.full_name ASC`,
        [schoolId]
      );
      headers = ["Admission No", "Student Name", "Class", "Section", "Marked Days", "Present", "Absent", "Late", "Attendance %"];
      rows = data.map((d) => {
        const tot = Number(d.total_days || 0);
        const pres = Number(d.present_days || 0) + Number(d.late_days || 0);
        return [d.admission_no, d.full_name, d.class_name, d.section_name, tot, d.present_days, d.absent_days, d.late_days, tot > 0 ? `${Math.round((pres / tot) * 100)}%` : "—"];
      });
    } else if (type === "fees" || type === "daily_closing") {
      if (!hasPerm(ctx, "fees.view")) {
        return NextResponse.json({ error: "Fee report access requires fees.view permission." }, { status: 403 });
      }
      if (type === "daily_closing") {
        title = `Daily Counter Closing Sheet (${date})`;
        const data = await query<RowDataPacket>(
          `SELECT p.receipt_no, p.paid_on, st.admission_no, st.full_name, c.name AS class_name,
                  p.amount_paise, p.reference_note, p.status, u.full_name AS collector
           FROM payments p
           INNER JOIN students st ON st.id = p.student_id
           LEFT JOIN classes c ON c.id = st.class_id
           LEFT JOIN users u ON u.id = p.collected_by
           WHERE p.school_id = ? AND p.paid_on = ?
           ORDER BY p.created_at ASC`,
          [schoolId, date]
        );
        headers = ["Receipt No", "Date", "Admission No", "Student", "Class", "Amount (INR)", "Note", "Status", "Collector"];
        rows = data.map((d) => [d.receipt_no, d.paid_on, d.admission_no, d.full_name, d.class_name, (Number(d.amount_paise) / 100).toFixed(2), d.reference_note, d.status, d.collector]);
      } else {
        title = "Outstanding Fees Report";
        const data = await query<RowDataPacket>(
          `SELECT fi.invoice_no, st.admission_no, st.full_name, c.name AS class_name, fi.billing_label,
                  fi.due_date, fi.total_paise, fi.paid_paise, (fi.total_paise - fi.paid_paise) AS balance_paise, fi.status
           FROM fee_invoices fi
           INNER JOIN students st ON st.id = fi.student_id
           LEFT JOIN classes c ON c.id = st.class_id
           WHERE fi.school_id = ?
           ORDER BY fi.status ASC, fi.due_date ASC`,
          [schoolId]
        );
        headers = ["Invoice No", "Admission No", "Student", "Class", "Label", "Due Date", "Total (INR)", "Paid (INR)", "Balance (INR)", "Status"];
        rows = data.map((d) => [
          d.invoice_no, d.admission_no, d.full_name, d.class_name, d.billing_label, d.due_date,
          (Number(d.total_paise) / 100).toFixed(2), (Number(d.paid_paise) / 100).toFixed(2), (Number(d.balance_paise) / 100).toFixed(2), d.status,
        ]);
      }
    } else {
      return NextResponse.json({ error: "Unknown report type." }, { status: 400 });
    }

    if (format === "csv") {
      const csv = buildCsv(headers, rows);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="schoolos-${type}-${date}.csv"`,
        },
      });
    }

    return NextResponse.json({ title, type, date, headers, rows });
  } catch (err) {
    return apiError(err);
  }
}
