import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { apiError, requireSchoolPerm } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { todayISO } from "@/lib/format";

export async function GET() {
  try {
    const auth = await requireSchoolPerm("fees.view");
    if (auth.error) return auth.error;
    const { schoolId } = auth;
    const today = todayISO();
    const monthStart = `${today.slice(0, 7)}-01`;

    const [
      todayCol,
      monthCol,
      outstandingRow,
      refundedRow,
      heads,
      structures,
      invoices,
      payments,
      classes,
      students,
      school,
    ] = await Promise.all([
      queryOne<RowDataPacket & { total: number; cnt: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS total, COUNT(*) AS cnt
         FROM payments WHERE school_id = ? AND status = 'completed' AND paid_on = ?`,
        [schoolId, today]
      ),
      queryOne<RowDataPacket & { total: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS total
         FROM payments WHERE school_id = ? AND status = 'completed' AND paid_on >= ?`,
        [schoolId, monthStart]
      ),
      queryOne<RowDataPacket & { total: number; cnt: number }>(
        `SELECT COALESCE(SUM(total_paise - paid_paise), 0) AS total, COUNT(*) AS cnt
         FROM fee_invoices WHERE school_id = ? AND status IN ('unpaid','partial')`,
        [schoolId]
      ),
      queryOne<RowDataPacket & { total: number }>(
        `SELECT COALESCE(SUM(amount_paise), 0) AS total FROM refunds WHERE school_id = ?`,
        [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name, description, is_active FROM fee_heads WHERE school_id = ? ORDER BY name ASC`, [schoolId]),
      query<RowDataPacket>(
        `SELECT fs.id, fs.name, fs.frequency, fs.class_id, c.name AS class_name,
                COALESCE(SUM(fsi.amount_paise), 0) AS total_paise
         FROM fee_structures fs
         INNER JOIN classes c ON c.id = fs.class_id
         LEFT JOIN fee_structure_items fsi ON fsi.fee_structure_id = fs.id
         WHERE fs.school_id = ?
         GROUP BY fs.id, fs.name, fs.frequency, fs.class_id, c.name
         ORDER BY c.sort_order ASC, fs.name ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT fi.id, fi.invoice_no, fi.billing_label, fi.due_date, fi.subtotal_paise,
                fi.discount_paise, fi.late_fee_paise, fi.total_paise, fi.paid_paise,
                (fi.total_paise - fi.paid_paise) AS balance_paise,
                fi.status, fi.discount_reason,
                st.id AS student_id, st.full_name AS student_name, st.admission_no,
                c.name AS class_name, sec.name AS section_name
         FROM fee_invoices fi
         INNER JOIN students st ON st.id = fi.student_id
         LEFT JOIN classes c ON c.id = st.class_id
         LEFT JOIN sections sec ON sec.id = st.section_id
         WHERE fi.school_id = ?
         ORDER BY CASE fi.status WHEN 'unpaid' THEN 0 WHEN 'partial' THEN 1 ELSE 2 END, fi.due_date ASC`,
        [schoolId]
      ),
      query<RowDataPacket>(
        `SELECT p.id, p.receipt_no, p.amount_paise, p.paid_on, p.reference_note, p.status, p.created_at,
                st.full_name AS student_name, st.admission_no,
                c.name AS class_name, sec.name AS section_name,
                u.full_name AS collector_name,
                r.reason AS refund_reason
         FROM payments p
         INNER JOIN students st ON st.id = p.student_id
         LEFT JOIN classes c ON c.id = st.class_id
         LEFT JOIN sections sec ON sec.id = st.section_id
         LEFT JOIN users u ON u.id = p.collected_by
         LEFT JOIN refunds r ON r.payment_id = p.id
         WHERE p.school_id = ?
         ORDER BY p.created_at DESC
         LIMIT 100`,
        [schoolId]
      ),
      query<RowDataPacket>(`SELECT id, name FROM classes WHERE school_id = ? ORDER BY sort_order ASC, name ASC`, [schoolId]),
      query<RowDataPacket>(
        `SELECT st.id, st.full_name, st.admission_no, c.name AS class_name, sec.name AS section_name
         FROM students st
         LEFT JOIN classes c ON c.id = st.class_id
         LEFT JOIN sections sec ON sec.id = st.section_id
         WHERE st.school_id = ? AND st.status = 'active'
         ORDER BY st.full_name ASC`,
        [schoolId]
      ),
      queryOne<RowDataPacket>(
        `SELECT name, address, city, state, phone, email, receipt_prefix FROM schools WHERE id = ? LIMIT 1`,
        [schoolId]
      ),
    ]);

    return NextResponse.json({
      summary: {
        todayCollectionPaise: Number(todayCol?.total ?? 0),
        todayReceiptCount: Number(todayCol?.cnt ?? 0),
        monthCollectionPaise: Number(monthCol?.total ?? 0),
        outstandingPaise: Number(outstandingRow?.total ?? 0),
        openInvoiceCount: Number(outstandingRow?.cnt ?? 0),
        refundedPaise: Number(refundedRow?.total ?? 0),
      },
      school,
      heads,
      structures,
      invoices,
      payments,
      classes,
      students,
    });
  } catch (err) {
    return apiError(err);
  }
}
