import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { newId } from "@/lib/format";

const refundSchema = z.object({
  reason: z.string().min(4, "Provide a clear reason for reversing/refunding this receipt.").max(255),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSchoolPerm("fees.refund");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const { id } = await context.params;
    const { reason } = refundSchema.parse(await req.json());

    const res = await withTransaction(async (conn) => {
      const [payRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id, receipt_no, amount_paise, status FROM payments WHERE id = ? AND school_id = ? FOR UPDATE`,
        [id, schoolId]
      );
      const pay = payRows[0];
      if (!pay) return { error: "Receipt not found.", status: 404 as const };
      if (pay.status === "reversed") {
        return { error: "This receipt has already been reversed.", status: 400 as const };
      }

      await conn.execute(`UPDATE payments SET status = 'reversed' WHERE id = ? AND school_id = ?`, [id, schoolId]);
      await conn.execute(
        `INSERT INTO refunds (id, school_id, payment_id, amount_paise, reason, processed_by) VALUES (?, ?, ?, ?, ?, ?)`,
        [newId(), schoolId, id, pay.amount_paise, reason.trim(), ctx.userId]
      );

      // Reopen allocated invoices cleanly
      const [allocs] = await conn.execute<RowDataPacket[]>(
        `SELECT invoice_id, amount_paise FROM payment_allocations WHERE payment_id = ? AND school_id = ?`,
        [id, schoolId]
      );
      for (const a of allocs) {
        const [invRows] = await conn.execute<RowDataPacket[]>(
          `SELECT id, paid_paise, total_paise FROM fee_invoices WHERE id = ? AND school_id = ? FOR UPDATE`,
          [a.invoice_id, schoolId]
        );
        const inv = invRows[0];
        if (!inv) continue;
        const newPaid = Math.max(0, Number(inv.paid_paise) - Number(a.amount_paise));
        const newStatus = newPaid === 0 ? "unpaid" : newPaid >= Number(inv.total_paise) ? "paid" : "partial";
        await conn.execute(
          `UPDATE fee_invoices SET paid_paise = ?, status = ? WHERE id = ? AND school_id = ?`,
          [newPaid, newStatus, inv.id, schoolId]
        );
      }

      return { receiptNo: String(pay.receipt_no) };
    });

    if ("error" in res) return NextResponse.json({ error: res.error }, { status: res.status });

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "fee.receipt_reversed",
      entityType: "payment",
      entityId: id,
      summary: `Reversed receipt ${res.receiptNo}: ${reason.trim()}`,
    });

    return NextResponse.json({ ok: true, receiptNo: res.receiptNo });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
