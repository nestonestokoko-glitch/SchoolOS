"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Printer, RotateCcw, Download, IndianRupee } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { BackButton, KpiCard, Modal, PageHeader, StatusPill } from "@/components/UI";
import { formatDate, formatINR, todayISO } from "@/lib/format";

interface InvoiceRow {
  id: string;
  invoice_no: string;
  billing_label: string;
  due_date: string;
  total_paise: number;
  paid_paise: number;
  balance_paise: number;
  status: string;
  student_name: string;
  admission_no: string;
  class_name: string | null;
  section_name: string | null;
  discount_reason: string | null;
}

interface PaymentRow {
  id: string;
  receipt_no: string;
  amount_paise: number;
  paid_on: string;
  reference_note: string | null;
  status: string;
  student_name: string;
  admission_no: string;
  class_name: string | null;
  section_name: string | null;
  collector_name: string | null;
  refund_reason: string | null;
}

interface FeesData {
  summary: {
    todayCollectionPaise: number;
    todayReceiptCount: number;
    monthCollectionPaise: number;
    outstandingPaise: number;
    openInvoiceCount: number;
    refundedPaise: number;
  };
  school: { name: string; address: string | null; city: string | null; state: string; phone: string | null; receipt_prefix: string };
  heads: { id: string; name: string; description: string | null }[];
  structures: { id: string; name: string; frequency: string; class_name: string; total_paise: number }[];
  invoices: InvoiceRow[];
  payments: PaymentRow[];
  classes: { id: string; name: string }[];
  students: { id: string; full_name: string; admission_no: string; class_name: string | null; section_name: string | null }[];
}

export default function FeesPage() {
  const { can, toast } = useApp();
  const [data, setData] = useState<FeesData | null>(null);
  const [tab, setTab] = useState<"invoices" | "receipts" | "config">("invoices");
  const [collecting, setCollecting] = useState<InvoiceRow | null>(null);
  const [collectAmt, setCollectAmt] = useState("");
  const [collectDate, setCollectDate] = useState(todayISO());
  const [collectNote, setCollectNote] = useState("");
  const [printing, setPrinting] = useState<PaymentRow | null>(null);
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [invOpen, setInvOpen] = useState(false);
  const [invForm, setInvForm] = useState({
    targetMode: "class" as "class" | "student",
    className: "",
    studentLabel: "",
    billingLabel: "January 2027 Tuition Fee",
    dueDate: todayISO(),
    amountRupees: "1500",
    discountRupees: "0",
    discountReason: "",
  });
  const [headForm, setHeadForm] = useState({ name: "", description: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/fees", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setData(d);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCollect(e: React.FormEvent) {
    e.preventDefault();
    if (!collecting) return;
    const res = await fetch("/api/v1/fees/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId: collecting.id,
        amountRupees: Number(collectAmt),
        paidOn: collectDate,
        referenceNote: collectNote.trim() || undefined,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not record receipt", "error");
    toast(`Receipt ${j.receiptNo} saved to MySQL!`);
    setCollecting(null);
    setCollectNote("");
    void load();
  }

  async function handleRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refunding) return;
    const res = await fetch(`/api/v1/fees/payments/${refunding.id}/refund`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: refundReason }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not reverse receipt", "error");
    toast(`Receipt ${j.receiptNo} reversed & invoice reopened`);
    setRefunding(null);
    setRefundReason("");
    void load();
  }

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    const matchedClass = invForm.targetMode === "class"
      ? data?.classes.find((c) => c.name.toLowerCase() === invForm.className.trim().toLowerCase())
      : undefined;
    const matchedStudent = invForm.targetMode === "student"
      ? data?.students.find((s) => {
          const q = invForm.studentLabel.trim().toLowerCase();
          return `${s.full_name} (${s.admission_no})`.toLowerCase() === q
            || s.admission_no.toLowerCase() === q
            || s.full_name.toLowerCase() === q;
        })
      : undefined;
    if (invForm.targetMode === "class" && !matchedClass) {
      return toast("Enter an existing class name from your school.", "error");
    }
    if (invForm.targetMode === "student" && !matchedStudent) {
      return toast("Enter a matching student name or admission number.", "error");
    }
    const res = await fetch("/api/v1/fees/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_invoice",
        classId: matchedClass?.id,
        studentId: matchedStudent?.id,
        billingLabel: invForm.billingLabel,
        dueDate: invForm.dueDate,
        amountRupees: Number(invForm.amountRupees),
        discountRupees: Number(invForm.discountRupees || 0),
        discountReason: invForm.discountReason || undefined,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Failed to generate invoices", "error");
    toast(`Generated ${j.createdCount} invoice(s)`);
    setInvOpen(false);
    void load();
  }

  async function handleAddHead(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/fees/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_head", ...headForm }),
    });
    if (!res.ok) return toast("Could not add fee category", "error");
    toast("Fee category added");
    setHeadForm({ name: "", description: "" });
    void load();
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Offline Counter Fees · No Online Gateway"
        title="Fees & Printable Receipts"
        subtitle="Record fee receipts collected at your school office counter. Razorpay and online payment gateways are completely removed."
        onBack={tab !== "invoices" ? () => setTab("invoices") : undefined}
        backLabel={tab !== "invoices" ? "Back to Invoices" : "Back"}
        actions={
          <>
            <a href="/api/v1/reports?type=daily_closing&format=csv" className="button-secondary inline-flex items-center gap-2 text-[14px]">
              <Download className="w-4 h-4" /> Daily Closing CSV
            </a>
            {can("fees.configure") && (
              <button onClick={() => setInvOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
                <Plus className="w-4 h-4" /> Generate invoices
              </button>
            )}
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <KpiCard
          dark
          label="Today's Counter Collection"
          value={formatINR(data?.summary.todayCollectionPaise ?? 0)}
          hint={`${data?.summary.todayReceiptCount ?? 0} receipt(s) today`}
          icon={<IndianRupee className="w-4 h-4" />}
        />
        <KpiCard label="This Month Collected" value={formatINR(data?.summary.monthCollectionPaise ?? 0)} hint="Completed offline entries" />
        <KpiCard label="Outstanding Dues" value={formatINR(data?.summary.outstandingPaise ?? 0)} hint={`${data?.summary.openInvoiceCount ?? 0} unpaid / partial invoice(s)`} />
        <KpiCard label="Total Reversals" value={formatINR(data?.summary.refundedPaise ?? 0)} hint="Reason-logged refunds" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {([
          ["invoices", `Invoices & Dues (${data?.invoices.length ?? 0})`],
          ["receipts", `Receipts (${data?.payments.length ?? 0})`],
          ["config", "Fee Categories & Structures"],
        ] as const).map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-full text-[13.5px] font-semibold ${
              tab === k ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === "invoices" && (
        <div className="card-light overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="bg-canvas-lavender/60 border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                  <th className="py-3 px-4">Invoice</th><th className="py-3 px-4">Student</th><th className="py-3 px-4">Label</th><th className="py-3 px-4">Total</th><th className="py-3 px-4">Balance</th><th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {data?.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 px-4 font-mono text-[12.5px] text-ink-muted80">{inv.invoice_no}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink">{inv.student_name}</div>
                      <div className="text-[12px] text-ink-muted60">{inv.class_name} {inv.section_name} · {inv.admission_no}</div>
                    </td>
                    <td className="py-3 px-4 text-ink-muted80">
                      <div>{inv.billing_label}</div>
                      <div className="text-[12px] text-ink-muted48">Due {formatDate(inv.due_date)}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{formatINR(inv.total_paise)}</td>
                    <td className="py-3 px-4 tabular-nums font-bold text-ink">{formatINR(inv.balance_paise)}</td>
                    <td className="py-3 px-4"><StatusPill status={inv.status} /></td>
                    <td className="py-3 px-4 text-right">
                      {inv.balance_paise > 0 && can("fees.collect") && (
                        <button
                          onClick={() => {
                            setCollecting(inv);
                            setCollectAmt(String(inv.balance_paise / 100));
                            setCollectDate(todayISO());
                          }}
                          className="button-primary min-h-[34px] px-3.5 text-[12.5px]"
                        >
                          Record receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "receipts" && (
        <div className="card-light overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="bg-canvas-lavender/60 border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                  <th className="py-3 px-4">Receipt No</th><th className="py-3 px-4">Student</th><th className="py-3 px-4">Date</th><th className="py-3 px-4">Amount</th><th className="py-3 px-4">Counter Note</th><th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {data?.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-[13px] font-semibold text-primary-deep">{p.receipt_no}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink">{p.student_name}</div>
                      <div className="text-[12px] text-ink-muted60">{p.class_name} {p.section_name}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{formatDate(p.paid_on)}</td>
                    <td className="py-3 px-4 tabular-nums font-bold text-ink">{formatINR(p.amount_paise)}</td>
                    <td className="py-3 px-4 text-[13px] text-ink-muted60">{p.refund_reason ? `Reversed: ${p.refund_reason}` : p.reference_note || "Office counter"}</td>
                    <td className="py-3 px-4"><StatusPill status={p.status} /></td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button onClick={() => setPrinting(p)} className="text-[13px] font-semibold text-primary hover:underline inline-flex items-center gap-1">
                        <Printer className="w-3.5 h-3.5" /> Print
                      </button>
                      {p.status === "completed" && can("fees.refund") && (
                        <button onClick={() => setRefunding(p)} className="text-[13px] font-semibold text-rose-700 hover:underline inline-flex items-center gap-1">
                          <RotateCcw className="w-3.5 h-3.5" /> Reverse
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "config" && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="card-light p-6">
            <h2 className="text-[18px] font-bold text-ink mb-3">Fee Categories</h2>
            <div className="divide-y divide-hairline-soft mb-5">
              {data?.heads.map((h) => (
                <div key={h.id} className="py-2.5">
                  <p className="font-semibold text-ink">{h.name}</p>
                  {h.description && <p className="text-[12.5px] text-ink-muted60">{h.description}</p>}
                </div>
              ))}
            </div>
            {can("fees.configure") && (
              <form onSubmit={handleAddHead} className="space-y-2.5 pt-4 border-t border-hairline-light">
                <h3 className="font-semibold text-[14.5px] text-ink">Add Fee Category</h3>
                <input required className="input-light" placeholder="e.g. Library Fee" value={headForm.name} onChange={(e) => setHeadForm({ ...headForm, name: e.target.value })} />
                <input className="input-light" placeholder="Short description" value={headForm.description} onChange={(e) => setHeadForm({ ...headForm, description: e.target.value })} />
                <button className="button-primary text-[13.5px]">Save category</button>
              </form>
            )}
          </div>
          <div className="card-light p-6">
            <h2 className="text-[18px] font-bold text-ink mb-3">Class Fee Structures</h2>
            {data?.structures.length === 0 ? (
              <p className="text-[14px] text-ink-muted60">No structures configured yet.</p>
            ) : (
              <div className="space-y-3">
                {data?.structures.map((fs) => (
                  <div key={fs.id} className="p-4 rounded-[14px] bg-canvas-lavender flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-ink">{fs.name}</p>
                      <p className="text-[12.5px] text-ink-muted60">{fs.class_name} · {fs.frequency}</p>
                    </div>
                    <span className="font-bold text-primary-deep tabular-nums">{formatINR(fs.total_paise)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Record Offline Receipt Modal (NO payment gateway / NO Razorpay!) */}
      <Modal
        open={Boolean(collecting)}
        title={`Record Receipt — ${collecting?.student_name || ""}`}
        subtitle={`${collecting?.billing_label || ""} · Pending balance: ${formatINR(collecting?.balance_paise)}`}
        onClose={() => setCollecting(null)}
      >
        <form onSubmit={handleCollect} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[13px] font-semibold text-ink-muted80">Amount Received (INR) *</label>
              <input required type="number" step="0.01" min="1" max={(collecting?.balance_paise || 0) / 100} placeholder="e.g. 1500" className="input-light mt-1 tabular-nums" value={collectAmt} onChange={(e) => setCollectAmt(e.target.value)} />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-ink-muted80">Receipt Date *</label>
              <input required type="date" className="input-light mt-1" value={collectDate} onChange={(e) => setCollectDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-[13px] font-semibold text-ink-muted80">Counter Note / Reference (optional)</label>
            <input className="input-light mt-1" value={collectNote} onChange={(e) => setCollectNote(e.target.value)} placeholder="e.g. Received at office counter / Cheque #4421" />
          </div>
          <p className="text-[12.5px] text-ink-muted60 bg-canvas-lavender rounded-[10px] p-3">
            This saves a locked sequential receipt directly in MySQL inside a database transaction. Partial payments keep the remaining balance open automatically.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCollecting(null)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Save receipt</button>
          </div>
        </form>
      </Modal>

      {/* Refund / Reversal Modal */}
      <Modal
        open={Boolean(refunding)}
        title={`Reverse Receipt ${refunding?.receipt_no || ""}`}
        subtitle={`Completed receipts are never deleted. This records a reversal for ${formatINR(refunding?.amount_paise)} and reopens the invoice.`}
        onClose={() => setRefunding(null)}
      >
        <form onSubmit={handleRefund} className="space-y-4">
          <textarea required minLength={4} rows={3} className="input-light" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Mandatory reason (e.g. Duplicate entry / Cheque bounced)" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRefunding(null)} className="button-secondary">Cancel</button>
            <button type="submit" className="px-5 py-2.5 rounded-full bg-rose-600 text-white font-semibold text-[14px]">Confirm reversal</button>
          </div>
        </form>
      </Modal>

      {/* Generate Invoice Modal */}
      <Modal open={invOpen} title="Generate Fee Invoices" subtitle="Assign a fee invoice to an entire class or one student." onClose={() => setInvOpen(false)}>
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="flex gap-2">
            <button type="button" onClick={() => setInvForm({ ...invForm, targetMode: "class" })} className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold ${invForm.targetMode === "class" ? "bg-primary text-white" : "bg-canvas-lavender text-ink"}`}>Whole class</button>
            <button type="button" onClick={() => setInvForm({ ...invForm, targetMode: "student" })} className={`px-3.5 py-1.5 rounded-full text-[13px] font-semibold ${invForm.targetMode === "student" ? "bg-primary text-white" : "bg-canvas-lavender text-ink"}`}>Single student</button>
          </div>
          {invForm.targetMode === "class" ? (
            <div>
              <input
                aria-label="Class"
                list="fee-class-options"
                required
                className="input-light"
                placeholder="Class (e.g. Class 5)"
                value={invForm.className}
                onChange={(e) => setInvForm({ ...invForm, className: e.target.value })}
              />
              <datalist id="fee-class-options">
                {data?.classes.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
            </div>
          ) : (
            <div>
              <input
                aria-label="Student"
                list="fee-student-options"
                required
                className="input-light"
                placeholder="Student name or admission no."
                value={invForm.studentLabel}
                onChange={(e) => setInvForm({ ...invForm, studentLabel: e.target.value })}
              />
              <datalist id="fee-student-options">
                {data?.students.map((s) => <option key={s.id} value={`${s.full_name} (${s.admission_no})`} />)}
              </datalist>
            </div>
          )}
          <input required className="input-light" placeholder="Billing label" value={invForm.billingLabel} onChange={(e) => setInvForm({ ...invForm, billingLabel: e.target.value })} />
          <div className="grid grid-cols-3 gap-2.5">
            <div><label className="text-[12px] font-semibold text-ink-muted80">Amount (₹)</label><input required type="number" placeholder="e.g. 1500" className="input-light mt-1" value={invForm.amountRupees} onChange={(e) => setInvForm({ ...invForm, amountRupees: e.target.value })} /></div>
            <div><label className="text-[12px] font-semibold text-ink-muted80">Discount (₹)</label><input type="number" placeholder="e.g. 0" className="input-light mt-1" value={invForm.discountRupees} onChange={(e) => setInvForm({ ...invForm, discountRupees: e.target.value })} /></div>
            <div><label className="text-[12px] font-semibold text-ink-muted80">Due Date</label><input required type="date" className="input-light mt-1" value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} /></div>
          </div>
          <input className="input-light" placeholder="Discount / scholarship reason (optional)" value={invForm.discountReason} onChange={(e) => setInvForm({ ...invForm, discountReason: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setInvOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Create invoices</button>
          </div>
        </form>
      </Modal>

      {/* Printable Receipt Modal */}
      {printing && data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(7,3,15,0.75)" }}>
          <div className="bg-white rounded-[18px] p-8 max-w-lg w-full print-sheet border border-hairline-light">
            <div className="mb-3 no-print">
              <BackButton label="Back" onClick={() => setPrinting(null)} />
            </div>
            <div className="text-center border-b border-hairline-light pb-4 mb-5">
              <h2 className="text-[22px] font-bold text-ink">{data.school.name}</h2>
              <p className="text-[13px] text-ink-muted60">
                {[data.school.address, data.school.city, data.school.state].filter(Boolean).join(", ")}
              </p>
              {data.school.phone && <p className="text-[12.5px] text-ink-muted60">Phone: {data.school.phone}</p>}
              <p className="eyebrow text-primary mt-3">Fee Receipt</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-[14px] mb-5">
              <div><span className="text-ink-muted48 text-[12px] block">Receipt No</span><strong className="font-mono">{printing.receipt_no}</strong></div>
              <div className="text-right"><span className="text-ink-muted48 text-[12px] block">Date</span><strong className="tabular-nums">{formatDate(printing.paid_on)}</strong></div>
              <div><span className="text-ink-muted48 text-[12px] block">Student</span><strong>{printing.student_name}</strong></div>
              <div className="text-right"><span className="text-ink-muted48 text-[12px] block">Admission / Class</span><span>{printing.admission_no} · {printing.class_name} {printing.section_name}</span></div>
            </div>
            <div className="p-4 rounded-[12px] bg-canvas-lavender flex items-center justify-between mb-4">
              <span className="font-semibold text-ink">Amount Received</span>
              <span className="text-[24px] font-bold text-primary-deep tabular-nums">{formatINR(printing.amount_paise)}</span>
            </div>
            <p className="text-[13px] text-ink-muted60">Note: {printing.reference_note || "Recorded at office counter"}</p>
            <p className="text-[12.5px] text-ink-muted48 mt-1">Collected by: {printing.collector_name || "School Office"}</p>
            <div className="flex justify-end gap-2 mt-6 no-print">
              <button onClick={() => setPrinting(null)} className="button-secondary">Close</button>
              <button onClick={() => window.print()} className="button-primary inline-flex items-center gap-2"><Printer className="w-4 h-4" /> Print receipt</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
