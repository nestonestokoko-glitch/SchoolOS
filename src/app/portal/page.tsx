"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { EmptyState, PageHeader, StatusPill } from "@/components/UI";
import { dayName, formatDate, formatINR } from "@/lib/format";

interface ChildBundle {
  child: { id: string; admission_no: string; full_name: string; class_name: string; section_name: string; roll_no: number | null };
  attendance: { session_date: string; status: string; remark: string | null }[];
  invoices: { id: string; invoice_no: string; billing_label: string; due_date: string; total_paise: number; paid_paise: number; balance_paise: number; status: string }[];
  payments: { id: string; receipt_no: string; amount_paise: number; paid_on: string; reference_note: string | null; status: string }[];
  homework: { id: string; title: string; instructions: string; due_date: string; subject_name: string }[];
  results: { exam_name: string; subject_name: string; max_marks: number; marks_obtained: number | null; is_absent: number }[];
  timetable: { day_of_week: number; period_label: string; start_time: string; subject_name: string; teacher_name: string | null }[];
}

interface PortalData {
  mode: "parent" | "student";
  children: ChildBundle[];
  notices: { id: string; title: string; body: string; published_at: string }[];
}

export default function PortalPage() {
  const [data, setData] = useState<PortalData | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    fetch("/api/v1/portal", { cache: "no-store" }).then(async (r) => {
      if (r.ok) setData(await r.json());
    });
  }, []);

  const current = data?.children[activeIdx];

  return (
    <AppShell>
      <PageHeader
        eyebrow={data?.mode === "parent" ? "Parent Portal" : "Student Portal"}
        title={data?.mode === "parent" ? "Your Children at a Glance" : "My School Portal"}
        subtitle="Attendance, homework, exam results, timetable, notices, and offline counter fee receipts (no online payment gateway)."
      />

      {!data ? (
        <div className="card-light p-8 text-center text-ink-muted60">Loading portal…</div>
      ) : data.children.length === 0 ? (
        <EmptyState title="No linked student profile yet" description="Ask the school office to link your account to your child's admission record." />
      ) : (
        <>
          {/* Sibling switcher */}
          {data.children.length > 1 && (
            <div className="flex flex-wrap gap-2 mb-5">
              {data.children.map((b, idx) => (
                <button
                  key={b.child.id}
                  onClick={() => setActiveIdx(idx)}
                  className={`px-4 py-2 rounded-full text-[14px] font-semibold ${
                    idx === activeIdx ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"
                  }`}
                >
                  {b.child.full_name} ({b.child.class_name} {b.child.section_name})
                </button>
              ))}
            </div>
          )}

          {current && (
            <div className="space-y-6">
              <div className="rounded-[18px] p-6 studio-hero text-white flex flex-wrap justify-between gap-4">
                <div>
                  <p className="eyebrow text-primary-eyebrow">{current.child.admission_no}</p>
                  <h2 className="text-[28px] font-bold mt-1">{current.child.full_name}</h2>
                  <p className="text-studio-dim text-[14.5px]">{current.child.class_name} Section {current.child.section_name} · Roll {current.child.roll_no ?? "—"}</p>
                </div>
                {data.mode === "parent" && (
                  <div className="text-right">
                    <p className="eyebrow text-primary-lav text-[11px]">Pending Fee Balance</p>
                    <p className="text-[30px] font-bold tabular-nums mt-1">
                      {formatINR(current.invoices.reduce((s, i) => s + Number(i.balance_paise), 0))}
                    </p>
                    <p className="text-[12px] text-studio-dim">Payable at school office counter</p>
                  </div>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div className="card-light p-6">
                  <h3 className="text-[17px] font-bold text-ink mb-3">Attendance</h3>
                  {current.attendance.length === 0 ? <p className="text-[14px] text-ink-muted60">No attendance yet.</p> : (
                    <div className="divide-y divide-hairline-soft">
                      {current.attendance.slice(0, 8).map((a) => (
                        <div key={a.session_date} className="py-2 flex justify-between items-center text-[14px]">
                          <span className="tabular-nums">{formatDate(a.session_date)}</span>
                          <StatusPill status={a.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {data.mode === "parent" && (
                  <div className="card-light p-6">
                    <h3 className="text-[17px] font-bold text-ink mb-3">Offline Fee Receipts</h3>
                    {current.payments.length === 0 ? <p className="text-[14px] text-ink-muted60">No receipts recorded yet.</p> : (
                      <div className="divide-y divide-hairline-soft">
                        {current.payments.map((p) => (
                          <div key={p.id} className="py-2.5 flex justify-between items-center text-[14px]">
                            <div>
                              <p className="font-mono font-semibold text-primary-deep text-[13px]">{p.receipt_no}</p>
                              <p className="text-[12px] text-ink-muted60">{formatDate(p.paid_on)} · {p.reference_note || "Office counter"}</p>
                            </div>
                            <span className="font-bold tabular-nums">{formatINR(p.amount_paise)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="card-light p-6">
                  <h3 className="text-[17px] font-bold text-ink mb-3">Homework</h3>
                  {current.homework.length === 0 ? <p className="text-[14px] text-ink-muted60">No homework assigned.</p> : (
                    <div className="space-y-3">
                      {current.homework.map((h) => (
                        <div key={h.id} className="p-3 rounded-[12px] bg-canvas-lavender">
                          <div className="flex justify-between text-[12px] text-primary-deep font-semibold">
                            <span>{h.subject_name}</span><span>Due {formatDate(h.due_date)}</span>
                          </div>
                          <p className="font-semibold text-ink mt-1">{h.title}</p>
                          <p className="text-[13px] text-ink-muted60 mt-0.5">{h.instructions}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card-light p-6">
                  <h3 className="text-[17px] font-bold text-ink mb-3">Published Exam Results</h3>
                  {current.results.length === 0 ? <p className="text-[14px] text-ink-muted60">No published results yet.</p> : (
                    <div className="divide-y divide-hairline-soft">
                      {current.results.map((r, idx) => (
                        <div key={idx} className="py-2 flex justify-between text-[14px]">
                          <span><strong>{r.subject_name}</strong> <span className="text-ink-muted48 text-[12px]">({r.exam_name})</span></span>
                          <span className="font-bold tabular-nums">{r.is_absent ? "AB" : `${r.marks_obtained} / ${r.max_marks}`}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card-light p-6 md:col-span-2">
                  <h3 className="text-[17px] font-bold text-ink mb-3">Weekly Timetable Snapshot</h3>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {[1, 2, 3, 4, 5].map((dow) => {
                      const items = current.timetable.filter((t) => t.day_of_week === dow);
                      return (
                        <div key={dow} className="p-3 rounded-[12px] bg-canvas-lavender">
                          <p className="font-bold text-primary-deep text-[13px] mb-2">{dayName(dow)}</p>
                          {items.length === 0 ? <p className="text-[12px] text-ink-muted48">—</p> : items.map((t, i) => (
                            <div key={i} className="text-[12.5px] mb-1.5">
                              <span className="font-semibold text-ink">{t.subject_name}</span>
                              <span className="block text-ink-muted60 text-[11px] tabular-nums">{t.start_time}</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
