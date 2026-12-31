"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Edit3, AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { EmptyState, Modal, PageHeader, StatusPill } from "@/components/UI";
import { formatDate, todayISO } from "@/lib/format";

type Status = "present" | "absent" | "late" | "excused";

interface RosterRow {
  id: string;
  admission_no: string;
  full_name: string;
  roll_no: number | null;
  record_id: string | null;
  attendance_status: Status | null;
  remark: string | null;
}

interface SummaryRow {
  student_id: string;
  admission_no: string;
  full_name: string;
  class_name: string | null;
  section_name: string | null;
  marked_days: number;
  present_days: number;
  absent_days: number;
  late_days: number;
}

export default function AttendancePage() {
  const { can, toast } = useApp();
  const [tab, setTab] = useState<"daily" | "summary">("daily");
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [sections, setSections] = useState<{ id: string; class_id: string; class_name: string; section_name: string }[]>([]);
  const [className, setClassName] = useState("");
  const [sectionName, setSectionName] = useState("");
  const initialized = useRef(false);
  const [date, setDate] = useState(todayISO());
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [students, setStudents] = useState<RosterRow[]>([]);
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [session, setSession] = useState<{ id: string; notes: string | null } | null>(null);
  const [holiday, setHoliday] = useState<{ title: string } | null>(null);
  const [logs, setLogs] = useState<{ student_name: string; old_status: string; new_status: string; reason: string; changed_at: string; changed_by_name: string | null }[]>([]);
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [correcting, setCorrecting] = useState<RosterRow | null>(null);
  const [corrStatus, setCorrStatus] = useState<string>("present");
  const [corrReason, setCorrReason] = useState("");
  const [dailyLoading, setDailyLoading] = useState(false);
  const dailyRequest = useRef(0);

  const matchedClass = classes.find((c) => c.name.toLowerCase() === className.trim().toLowerCase());
  const classId = matchedClass?.id || "";
  const sectionsForClass = classId ? sections.filter((s) => s.class_id === classId) : [];
  const matchedSection = sectionsForClass.find(
    (s) => s.section_name.toLowerCase() === sectionName.trim().toLowerCase()
  );
  const sectionId = matchedSection?.id || "";

  const loadDaily = useCallback(async (sec?: string, dt?: string) => {
    const request = ++dailyRequest.current;
    const activeDate = dt || date;
    if (!activeDate) { setDailyLoading(false); return; }
    const targetSectionId = sec !== undefined ? sec : sectionId;
    const trimmedName = sectionName.trim();
    if (initialized.current && !targetSectionId) {
      setStudents([]);
      setSession(null);
      setHoliday(null);
      setLogs([]);
      setMarks({});
      setDailyLoading(false);
      return;
    }
    setDailyLoading(true);
    const qs = new URLSearchParams({
      mode: "daily",
      date: activeDate,
      ...(targetSectionId ? { sectionId: targetSectionId } : {}),
      ...(!targetSectionId && classId && trimmedName ? { classId, sectionName: trimmedName } : {}),
    });
    let res: Response;
    try { res = await fetch(`/api/v1/attendance?${qs}`, { cache: "no-store" }); }
    catch { if (request === dailyRequest.current) setDailyLoading(false); return; }
    if (request !== dailyRequest.current) return;
    setDailyLoading(false);
    if (!res.ok) return;
    const d = await res.json();
    if (request !== dailyRequest.current) return;
    setClasses(d.classes || []);
    setSections(d.sections || []);
    if (!initialized.current) {
      initialized.current = true;
      const firstSec = (d.sections || []).find((s: { id: string }) => s.id === d.sectionId) || d.sections?.[0];
      if (firstSec) {
        setClassName(firstSec.class_name);
        setSectionName(firstSec.section_name);
      } else if (d.classes?.[0]) {
        setClassName(d.classes[0].name);
      }
    }
    setSession(d.session);
    setHoliday(d.holiday);
    setStudents(d.students || []);
    setLogs(d.logs || []);
    const next: Record<string, Status> = {};
    for (const st of d.students || []) next[st.id] = (st.attendance_status as Status) || "present";
    setMarks(next);
  }, [date, sectionId, classId, sectionName]);

  const loadSummary = useCallback(async () => {
    const trimmedClass = className.trim();
    const trimmedName = sectionName.trim();
    if (trimmedClass && !classId) {
      setSummary([]);
      return;
    }
    const qs = new URLSearchParams({
      mode: "summary",
      month,
      ...(sectionId ? { sectionId } : {}),
      ...(!sectionId && classId ? { classId } : {}),
      ...(!sectionId && trimmedName ? { sectionName: trimmedName } : {}),
    });
    const res = await fetch(`/api/v1/attendance?${qs}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setClasses(d.classes || []);
      setSections(d.sections || []);
      setSummary(d.summary || []);
    }
  }, [month, sectionId, classId, className, sectionName]);

  useEffect(() => {
    if (tab === "daily") void loadDaily();
    else void loadSummary();
  }, [tab, loadDaily, loadSummary]);

  async function submitAttendance() {
    if (dailyLoading || !date || !sectionId || students.length === 0) return;
    const res = await fetch("/api/v1/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sectionId,
        date,
        records: students.map((s) => ({ studentId: s.id, status: marks[s.id] || "present" })),
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error || "Could not submit attendance", "error");
    toast("Daily attendance saved to MySQL!");
    void loadDaily(sectionId, date);
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!correcting?.record_id) return;
    const normalized = corrStatus.trim().toLowerCase() as Status;
    if (!["present", "absent", "late", "excused"].includes(normalized)) {
      return toast("Enter present, absent, late, or excused.", "error");
    }
    const res = await fetch("/api/v1/attendance/correct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId: correcting.record_id, newStatus: normalized, reason: corrReason }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return toast(d.error || "Correction failed", "error");
    toast("Attendance corrected & logged");
    setCorrecting(null);
    setCorrReason("");
    void loadDaily(sectionId, date);
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Attendance Management"
        title="Daily Roll Call & Reports"
        subtitle="1-tap attendance taking. Prevents duplicates, skips holidays, and logs every correction with a reason."
        onBack={tab !== "daily" ? () => setTab("daily") : undefined}
        backLabel={tab !== "daily" ? "Back to Daily" : "Back"}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex gap-2">
          <button onClick={() => setTab("daily")} className={`px-4 py-2 rounded-full text-[13.5px] font-semibold ${tab === "daily" ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"}`}>
            Take Attendance
          </button>
          <button onClick={() => setTab("summary")} className={`px-4 py-2 rounded-full text-[13.5px] font-semibold ${tab === "summary" ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"}`}>
            Monthly Report
          </button>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <div>
            <input
              aria-label="Class"
              list="attendance-class-options"
              maxLength={60}
              className="input-light w-40"
              placeholder="Class (e.g. Class 5)"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
            />
            <datalist id="attendance-class-options">
              {classes.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </div>
          <input
            aria-label="Section"
            list="attendance-section-options"
            maxLength={30}
            className="input-light w-36"
            placeholder="e.g. A, B, C, D"
            value={sectionName}
            onChange={(e) => setSectionName(e.target.value)}
          />
          <datalist id="attendance-section-options">
            {sectionsForClass.map((s) => (
              <option key={s.id} value={s.section_name} />
            ))}
          </datalist>
          {tab === "daily" ? (
            <input aria-label="Attendance date" required type="date" className="input-light w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
          ) : (
            <input aria-label="Report month" required type="month" className="input-light w-auto" value={month} onChange={(e) => setMonth(e.target.value)} />
          )}
        </div>
      </div>

      {tab === "daily" && (
        <>
          {holiday && (
            <div className="card-light p-4 mb-5 bg-amber-50 border-amber-200 text-amber-900 flex items-center gap-2.5 text-[14px]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span><strong>Holiday:</strong> {holiday.title}. Regular attendance is blocked on this date.</span>
            </div>
          )}

          {session && (
            <div className="card-light p-4 mb-5 bg-canvas-lavender border-primary/20 flex flex-wrap items-center justify-between gap-2 text-[14px]">
              <span className="text-ink font-medium">
                Attendance already submitted for {formatDate(date)}. Corrections require a reason and are recorded in the audit trail.
              </span>
              <StatusPill status="active" label="Locked & Submitted" />
            </div>
          )}

          {students.length === 0 ? (
            <EmptyState title="No students in this section" description="Add students to this class section first to take attendance." />
          ) : (
            <div className="card-light overflow-hidden">
              {!session && !holiday && can("attendance.take") && (
                <div className="px-5 py-3 bg-canvas-lavender/60 border-b border-hairline-light flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13.5px] text-ink-muted80">Tap status buttons for each student, then submit.</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        const allP: Record<string, Status> = {};
                        students.forEach((s) => (allP[s.id] = "present"));
                        setMarks(allP);
                      }}
                      className="button-secondary text-[13px] min-h-[34px] px-3"
                    >
                      Mark all Present
                    </button>
                    <button disabled={dailyLoading || !date} onClick={() => void submitAttendance()} className="button-primary text-[13.5px] min-h-[36px] inline-flex items-center gap-1.5">
                      <Check className="w-4 h-4" /> Submit Attendance
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-hairline-soft">
                {students.map((st) => {
                  const val = marks[st.id] || "present";
                  return (
                    <div key={st.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-canvas-chip text-primary-deep font-bold text-[12.5px] flex items-center justify-center tabular-nums">
                          {st.roll_no ?? "—"}
                        </span>
                        <div>
                          <p className="font-semibold text-ink text-[15px]">{st.full_name}</p>
                          <p className="text-[12px] text-ink-muted60 font-mono">{st.admission_no}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {session ? (
                          <>
                            <StatusPill status={val} />
                            {st.remark && <span className="text-[12px] text-ink-muted60 ml-2">{st.remark}</span>}
                            {can("attendance.correct") && st.record_id && (
                              <button
                                onClick={() => {
                                  setCorrecting(st);
                                  setCorrStatus(val === "present" ? "absent" : "present");
                                }}
                                className="ml-2 text-[12.5px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Correct
                              </button>
                            )}
                          </>
                        ) : (
                          (["present", "absent", "late", "excused"] as Status[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={Boolean(holiday) || !can("attendance.take")}
                              onClick={() => setMarks((prev) => ({ ...prev, [st.id]: opt }))}
                              className={`px-3 py-1.5 rounded-full text-[12.5px] font-semibold capitalize transition border ${
                                val === opt
                                  ? opt === "present" ? "bg-emerald-600 text-white border-emerald-600"
                                  : opt === "absent" ? "bg-rose-600 text-white border-rose-600"
                                  : opt === "late" ? "bg-amber-500 text-white border-amber-500"
                                  : "bg-primary text-white border-primary"
                                  : "bg-white text-ink-muted60 border-hairline-light hover:bg-canvas-lavender"
                              }`}
                            >
                              {opt}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {logs.length > 0 && (
            <div className="card-light p-5 mt-5">
              <h3 className="font-bold text-ink text-[16px] mb-3">Correction History</h3>
              <div className="space-y-2 text-[13.5px]">
                {logs.map((l, i) => (
                  <div key={i} className="flex flex-wrap justify-between gap-2 border-b border-hairline-soft pb-2">
                    <span>
                      <strong>{l.student_name}</strong>: {l.old_status} → <strong>{l.new_status}</strong> ({l.reason})
                    </span>
                    <span className="text-ink-muted48 text-[12px]">{l.changed_by_name} · {formatDate(l.changed_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === "summary" && (
        <div className="card-light overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="bg-canvas-lavender/60 border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                  <th className="py-3 px-4">Student</th><th className="py-3 px-4">Class</th><th className="py-3 px-4">Marked</th><th className="py-3 px-4">Present</th><th className="py-3 px-4">Absent</th><th className="py-3 px-4">Late</th><th className="py-3 px-4">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {summary.map((r) => {
                  const tot = Number(r.marked_days || 0);
                  const pct = tot > 0 ? Math.round(((Number(r.present_days) + Number(r.late_days)) / tot) * 100) : null;
                  return (
                    <tr key={r.student_id}>
                      <td className="py-3 px-4 font-semibold text-ink">{r.full_name}</td>
                      <td className="py-3 px-4 text-ink-muted80">{r.class_name} {r.section_name}</td>
                      <td className="py-3 px-4 tabular-nums">{tot}</td>
                      <td className="py-3 px-4 tabular-nums text-emerald-700 font-semibold">{r.present_days}</td>
                      <td className="py-3 px-4 tabular-nums text-rose-700 font-semibold">{r.absent_days}</td>
                      <td className="py-3 px-4 tabular-nums text-amber-700">{r.late_days}</td>
                      <td className="py-3 px-4 tabular-nums font-bold text-ink">{pct !== null ? `${pct}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(correcting)}
        title={`Correct Attendance: ${correcting?.full_name || ""}`}
        subtitle="Original record is preserved in attendance_change_logs."
        onClose={() => setCorrecting(null)}
      >
        <form onSubmit={submitCorrection} className="space-y-4">
          <div>
            <label htmlFor="attendance-corr-status" className="text-[13px] font-semibold text-ink-muted80">New Status</label>
            <input
              id="attendance-corr-status"
              list="attendance-status-options"
              required
              className="input-light mt-1"
              placeholder="e.g. present, absent, late, excused"
              value={corrStatus}
              onChange={(e) => setCorrStatus(e.target.value)}
            />
            <datalist id="attendance-status-options">
              <option value="present" />
              <option value="absent" />
              <option value="late" />
              <option value="excused" />
            </datalist>
          </div>
          <div>
            <label className="text-[13px] font-semibold text-ink-muted80">Reason (required) *</label>
            <textarea required minLength={4} rows={3} className="input-light mt-1" value={corrReason} onChange={(e) => setCorrReason(e.target.value)} placeholder="e.g. Student arrived late during assembly after parent call" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCorrecting(null)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Save correction</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
