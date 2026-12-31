"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Archive } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { PageHeader, StatusPill } from "@/components/UI";
import { formatDate, formatINR } from "@/lib/format";

type Tab = "overview" | "attendance" | "fees" | "results" | "activity";

interface StudentProfileData {
  student: {
    id: string;
    admission_no: string;
    full_name: string;
    dob: string | null;
    gender: string | null;
    blood_group: string | null;
    address: string | null;
    admission_date: string;
    roll_no: number | null;
    pen_no: string | null;
    status: string;
    class_name: string | null;
    section_name: string | null;
    academic_year_name: string | null;
  };
  guardians: { id: string; full_name: string; phone: string; email: string | null; relationship: string; address: string | null }[];
  attendance: { session_date: string; status: string; remark: string | null }[];
  invoices: { id: string; invoice_no: string; billing_label: string; due_date: string; total_paise: number; paid_paise: number; status: string }[] | null;
  payments: { id: string; receipt_no: string; amount_paise: number; paid_on: string; reference_note: string | null; status: string }[] | null;
  results: { exam_name: string; exam_status: string; subject_name: string; max_marks: number; marks_obtained: number | null; is_absent: number }[];
  activity: { action: string; summary: string; created_at: string }[];
}

export default function StudentDetailPage() {
  const params = useParams<{ id: string }>();
  const { can, toast } = useApp();
  const [data, setData] = useState<StudentProfileData | null>(null);
  const [tab, setTab] = useState<Tab>("overview");

  const load = useCallback(async () => {
    const res = await fetch(`/api/v1/students/${params.id}`, { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, [params.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeStatus(newStatus: "active" | "transferred" | "archived") {
    const res = await fetch(`/api/v1/students/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) {
      toast(`Student marked ${newStatus} (history preserved)`);
      void load();
    } else {
      const j = await res.json().catch(() => ({}));
      toast(j.error || "Update failed", "error");
    }
  }

  if (!data) {
    return (
      <AppShell>
        <div className="card-light p-8 text-center text-ink-muted60">Loading student profile…</div>
      </AppShell>
    );
  }

  const s = data.student;
  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Personal & Guardians" },
    { id: "attendance", label: `Attendance (${data.attendance.length})` },
    ...(data.invoices !== null ? [{ id: "fees" as Tab, label: "Fees & Receipts" }] : []),
    { id: "results", label: `Exam Results (${data.results.length})` },
    { id: "activity", label: "Activity Log" },
  ];

  return (
    <AppShell>
      <Link href="/students" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-primary hover:underline mb-3">
        <ArrowLeft className="w-4 h-4" /> Back to Students
      </Link>
      <PageHeader
        eyebrow={`${s.admission_no} · ${s.class_name || "—"} ${s.section_name || ""}`}
        title={s.full_name}
        subtitle={`Roll ${s.roll_no ?? "—"} · Session ${s.academic_year_name || "Current"} · Admitted ${formatDate(s.admission_date)}`}
        actions={
          <>
            <StatusPill status={s.status} />
            {can("students.update") && s.status === "active" && (
              <button onClick={() => void changeStatus("archived")} className="button-secondary inline-flex items-center gap-2 text-[13.5px]">
                <Archive className="w-4 h-4" /> Archive (keeps history)
              </button>
            )}
            {can("students.update") && s.status !== "active" && (
              <button onClick={() => void changeStatus("active")} className="button-primary text-[13.5px]">
                Restore active
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-2 mb-5">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-full text-[13.5px] font-semibold transition ${
              tab === t.id ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80 hover:bg-canvas-lavender"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="card-light p-6 space-y-3">
            <h2 className="text-[17px] font-bold text-ink">Student Information</h2>
            <dl className="grid grid-cols-2 gap-3 text-[14px]">
              <div><dt className="text-ink-muted48 text-[12px]">Admission No</dt><dd className="font-mono text-ink">{s.admission_no}</dd></div>
              <div><dt className="text-ink-muted48 text-[12px]">Class / Section</dt><dd className="font-medium text-ink">{s.class_name} {s.section_name}</dd></div>
              <div><dt className="text-ink-muted48 text-[12px]">Date of Birth</dt><dd className="text-ink">{formatDate(s.dob)}</dd></div>
              <div><dt className="text-ink-muted48 text-[12px]">Gender</dt><dd className="text-ink">{s.gender || "—"}</dd></div>
              <div><dt className="text-ink-muted48 text-[12px]">Blood Group</dt><dd className="text-ink">{s.blood_group || "—"}</dd></div>
              <div><dt className="text-ink-muted48 text-[12px]">PEN / APAAR</dt><dd className="font-mono text-ink">{s.pen_no || "—"}</dd></div>
              <div className="col-span-2"><dt className="text-ink-muted48 text-[12px]">Address</dt><dd className="text-ink">{s.address || "—"}</dd></div>
            </dl>
          </div>
          <div className="card-light p-6 space-y-3">
            <h2 className="text-[17px] font-bold text-ink">Guardians</h2>
            {data.guardians.map((g) => (
              <div key={g.id} className="p-4 rounded-[14px] bg-canvas-lavender border border-hairline-light">
                <div className="flex justify-between">
                  <p className="font-semibold text-ink">{g.full_name}</p>
                  <span className="text-[12px] font-semibold text-primary-deep">{g.relationship}</span>
                </div>
                <p className="text-[13.5px] text-ink-muted80 tabular-nums mt-1">{g.phone}</p>
                {g.email && <p className="text-[13px] text-ink-muted60">{g.email}</p>}
                {g.address && <p className="text-[12.5px] text-ink-muted60 mt-1">{g.address}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "attendance" && (
        <div className="card-light p-6">
          <h2 className="text-[17px] font-bold text-ink mb-4">Recent Attendance History</h2>
          {data.attendance.length === 0 ? (
            <p className="text-[14px] text-ink-muted60">No attendance entries yet.</p>
          ) : (
            <div className="divide-y divide-hairline-soft">
              {data.attendance.map((a) => (
                <div key={a.session_date} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-ink tabular-nums">{formatDate(a.session_date)}</p>
                    {a.remark && <p className="text-[12.5px] text-ink-muted60">{a.remark}</p>}
                  </div>
                  <StatusPill status={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "fees" && data.invoices !== null && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="card-light p-6">
            <h2 className="text-[17px] font-bold text-ink mb-3">Fee Invoices</h2>
            {data.invoices.length === 0 ? (
              <p className="text-[14px] text-ink-muted60">No invoices assigned yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.invoices.map((i) => (
                  <div key={i.id} className="p-3.5 rounded-[12px] bg-canvas-lavender flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-ink text-[14px]">{i.billing_label}</p>
                      <p className="text-[12px] text-ink-muted60 tabular-nums">{i.invoice_no} · Due {formatDate(i.due_date)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-ink tabular-nums">{formatINR(i.total_paise - i.paid_paise)} due</p>
                      <StatusPill status={i.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card-light p-6">
            <h2 className="text-[17px] font-bold text-ink mb-3">Offline Counter Receipts</h2>
            {!data.payments || data.payments.length === 0 ? (
              <p className="text-[14px] text-ink-muted60">No payments recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.payments.map((p) => (
                  <div key={p.id} className="p-3.5 rounded-[12px] border border-hairline-light flex justify-between items-center">
                    <div>
                      <p className="font-mono text-[13px] font-semibold text-ink">{p.receipt_no}</p>
                      <p className="text-[12px] text-ink-muted60">{formatDate(p.paid_on)} · {p.reference_note || "Office counter"}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-ink tabular-nums">{formatINR(p.amount_paise)}</p>
                      <StatusPill status={p.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "results" && (
        <div className="card-light p-6">
          <h2 className="text-[17px] font-bold text-ink mb-4">Examination Marks</h2>
          {data.results.length === 0 ? (
            <p className="text-[14px] text-ink-muted60">No exam marks entered yet.</p>
          ) : (
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                  <th className="py-2">Exam</th><th className="py-2">Subject</th><th className="py-2">Marks</th><th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {data.results.map((r, i) => (
                  <tr key={i}>
                    <td className="py-2.5 font-medium text-ink">{r.exam_name}</td>
                    <td className="py-2.5 text-ink-muted80">{r.subject_name}</td>
                    <td className="py-2.5 tabular-nums font-semibold">{r.is_absent ? "AB" : `${r.marks_obtained ?? "—"} / ${r.max_marks}`}</td>
                    <td className="py-2.5"><StatusPill status={r.exam_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === "activity" && (
        <div className="card-light p-6">
          <h2 className="text-[17px] font-bold text-ink mb-4">Audit Trail</h2>
          {data.activity.length === 0 ? (
            <p className="text-[14px] text-ink-muted60">No activity recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {data.activity.map((a, i) => (
                <div key={i} className="text-[14px] flex justify-between gap-4 border-b border-hairline-soft pb-2.5">
                  <span className="text-ink">{a.summary}</span>
                  <span className="text-[12px] text-ink-muted48 tabular-nums shrink-0">{formatDate(a.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
