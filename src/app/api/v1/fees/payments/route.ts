import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { newId, rupeesToPaise, todayISO } from "@/lib/format";
import { optionalDate } from "@/lib/validation";

// Offline counter receipt recording ONLY (zero Razorpay, zero online gateway!)
const collectSchema = z.object({
  invoiceId: z.string().uuid(),
  amountRupees: z.number().positive("Enter a valid amount greater than zero."),
  paidOn: optionalDate,
  referenceNote: z.string().max(180).optional().nullable(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("fees.collect");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = collectSchema.parse(await req.json());
    const amountPaise = rupeesToPaise(body.amountRupees);
    if (amountPaise <= 0) {
      return NextResponse.json({ error: "Amount must be greater than zero." }, { status: 400 });
    }

    const result = await withTransaction(async (conn) => {
      // Row-lock school sequence so concurrent accountants never get duplicate receipt numbers
      const [schoolRows] = await conn.execute<RowDataPacket[]>(
        `SELECT receipt_prefix, next_receipt_seq FROM schools WHERE id = ? FOR UPDATE`,
        [schoolId]
      );
      const prefix = String(schoolRows[0]?.receipt_prefix || "RCP");
      let seq = Number(schoolRows[0]?.next_receipt_seq || 1);

      const [invRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, student_id, total_paise, paid_paise, status, invoice_no, billing_label
         FROM fee_invoices WHERE id = ? AND school_id = ? FOR UPDATE`,
        [body.invoiceId, schoolId]
      );
      const inv = invRows[0];
      if (!inv) return { error: "Invoice not found.", status: 404 as const };

      const balance = Number(inv.total_paise) - Number(inv.paid_paise);
      if (balance <= 0 || inv.status === "paid" || inv.status === "waived") {
        return { error: "This invoice is already fully settled.", status: 400 as const };
      }
      if (amountPaise > balance) {
        return { error: "Amount entered exceeds the pending balance on this invoice.", status: 400 as const };
      }

      let receiptNo = `${prefix}-${String(seq).padStart(4, "0")}`;
      // Older installations can have a sequence pointing at an existing receipt.
      // The school row lock serializes this check with other collections.
      while (true) {
        const [existing] = await conn.execute<RowDataPacket[]>(
          "SELECT id FROM payments WHERE school_id = ? AND receipt_no = ? LIMIT 1", [schoolId, receiptNo]
        );
        if (!existing.length) break;
        seq++;
        receiptNo = `${prefix}-${String(seq).padStart(4, "0")}`;
      }
      const paymentId = newId();
      const paidOn = body.paidOn || todayISO();

      await conn.execute(`UPDATE schools SET next_receipt_seq = ? WHERE id = ?`, [seq + 1, schoolId]);
      await conn.execute(
        `INSERT INTO payments (id, school_id, student_id, receipt_no, amount_paise, paid_on, reference_note, collected_by, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed')`,
        [paymentId, schoolId, inv.student_id, receiptNo, amountPaise, paidOn, body.referenceNote?.trim() || "Recorded at office counter", ctx.userId]
      );
      await conn.execute(
        `INSERT INTO payment_allocations (id, school_id, payment_id, invoice_id, amount_paise) VALUES (?, ?, ?, ?, ?)`,
        [newId(), schoolId, paymentId, inv.id, amountPaise]
      );

      const newPaid = Number(inv.paid_paise) + amountPaise;
      const newStatus = newPaid >= Number(inv.total_paise) ? "paid" : "partial";
      await conn.execute(
        `UPDATE fee_invoices SET paid_paise = ?, status = ? WHERE id = ? AND school_id = ?`,
        [newPaid, newStatus, inv.id, schoolId]
      );

      return { paymentId, receiptNo, studentId: String(inv.student_id), newStatus, billingLabel: String(inv.billing_label) };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "fee.receipt_recorded",
      entityType: "payment",
      entityId: result.paymentId,
      summary: `Recorded offline receipt ${result.receiptNo} for ${result.billingLabel}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
