import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { apiError, logAudit, requireSchoolPerm } from "@/lib/auth";
import { execute, queryOne, withTransaction } from "@/lib/db";
import { newId, rupeesToPaise } from "@/lib/format";
import { isoDate } from "@/lib/validation";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_head"),
    name: z.string().min(2).max(80),
    description: z.string().max(180).optional(),
  }),
  z.object({
    action: z.literal("create_structure"),
    classId: z.string().uuid(),
    name: z.string().min(2).max(120),
    frequency: z.enum(["monthly", "quarterly", "half_yearly", "annually", "one_time"]),
    items: z.array(z.object({ feeHeadId: z.string().uuid(), amountRupees: z.number().positive() })).min(1),
  }),
  z.object({
    action: z.literal("create_invoice"),
    studentId: z.string().uuid().optional(),
    classId: z.string().uuid().optional(),
    billingLabel: z.string().min(2).max(80),
    dueDate: isoDate,
    amountRupees: z.number().positive(),
    discountRupees: z.number().min(0).optional(),
    lateFeeRupees: z.number().min(0).optional(),
    discountReason: z.string().max(180).optional(),
    feeHeadId: z.string().uuid().optional().nullable(),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSchoolPerm("fees.configure");
    if (auth.error) return auth.error;
    const { ctx, schoolId } = auth;
    const body = schema.parse(await req.json());

    if (body.action === "create_head") {
      const id = newId();
      await execute(`INSERT INTO fee_heads (id, school_id, name, description) VALUES (?, ?, ?, ?)`, [
        id, schoolId, body.name.trim(), body.description?.trim() || null,
      ]);
      return NextResponse.json({ id }, { status: 201 });
    }

    if (body.action === "create_structure") {
      const ay = await queryOne<RowDataPacket & { id: string }>(
        `SELECT id FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, start_date DESC LIMIT 1`,
        [schoolId]
      );
      if (!ay) return NextResponse.json({ error: "Create an academic year first." }, { status: 400 });

      const id = await withTransaction(async (conn) => {
        const fsId = newId();
        await conn.execute(
          `INSERT INTO fee_structures (id, school_id, academic_year_id, class_id, name, frequency) VALUES (?, ?, ?, ?, ?, ?)`,
          [fsId, schoolId, ay.id, body.classId, body.name.trim(), body.frequency]
        );
        for (const item of body.items) {
          await conn.execute(
            `INSERT INTO fee_structure_items (id, school_id, fee_structure_id, fee_head_id, amount_paise) VALUES (?, ?, ?, ?, ?)`,
            [newId(), schoolId, fsId, item.feeHeadId, rupeesToPaise(item.amountRupees)]
          );
        }
        return fsId;
      });
      await logAudit({ schoolId, userId: ctx.userId, action: "fee.structure_created", entityType: "fee_structure", entityId: id, summary: `Created fee structure ${body.name}` });
      return NextResponse.json({ id }, { status: 201 });
    }

    // Generate invoice for a single student or every active student in a class
    if (!body.studentId && !body.classId) {
      return NextResponse.json({ error: "Select a student or a class." }, { status: 400 });
    }

    const subtotal = rupeesToPaise(body.amountRupees);
    const discount = rupeesToPaise(body.discountRupees || 0);
    const lateFee = rupeesToPaise(body.lateFeeRupees || 0);
    const total = Math.max(0, subtotal - discount + lateFee);

    const created = await withTransaction(async (conn) => {
      const [ayRows] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM academic_years WHERE school_id = ? ORDER BY is_current DESC, start_date DESC LIMIT 1`,
        [schoolId]
      );
      const ayId = ayRows[0]?.id || null;

      const [targets] = body.studentId
        ? await conn.execute<RowDataPacket[]>(
            `SELECT id FROM students WHERE id = ? AND school_id = ?`,
            [body.studentId, schoolId]
          )
        : await conn.execute<RowDataPacket[]>(
            `SELECT id FROM students WHERE class_id = ? AND school_id = ? AND status = 'active'`,
            [body.classId ?? "", schoolId]
          );

      const ids: string[] = [];
      for (const stu of targets) {
        const invId = newId();
        const invNo = `INV-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 89999))}`;
        await conn.execute(
          `INSERT INTO fee_invoices (id, school_id, student_id, academic_year_id, invoice_no, billing_label, due_date, subtotal_paise, discount_paise, late_fee_paise, total_paise, paid_paise, status, discount_reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
          [
            invId, schoolId, stu.id, ayId, invNo, body.billingLabel.trim(), body.dueDate,
            subtotal, discount, lateFee, total, total === 0 ? "waived" : "unpaid", body.discountReason?.trim() || null,
          ]
        );
        await conn.execute(
          `INSERT INTO fee_invoice_items (id, school_id, invoice_id, fee_head_id, label, amount_paise) VALUES (?, ?, ?, ?, ?, ?)`,
          [newId(), schoolId, invId, body.feeHeadId || null, body.billingLabel.trim(), subtotal]
        );
        ids.push(invId);
      }
      return ids;
    });

    await logAudit({
      schoolId,
      userId: ctx.userId,
      action: "fee.invoices_generated",
      entityType: "fee_invoice",
      summary: `Generated ${created.length} fee invoice(s) for "${body.billingLabel}"`,
    });

    return NextResponse.json({ createdCount: created.length, ids: created }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.errors[0]?.message || "Invalid input." }, { status: 400 });
    return apiError(err);
  }
}
