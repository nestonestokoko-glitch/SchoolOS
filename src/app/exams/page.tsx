"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Printer, CheckCircle2, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { Modal, PageHeader, StatusPill } from "@/components/UI";
import { todayISO } from "@/lib/format";

interface ReportCard {
  studentId: string;
  admissionNo: string;
  fullName: string;
  rollNo: number | null;
  sectionName: string | null;
  subjects: { subjectName: string; maxMarks: number; obtained: number | null; isAbsent: boolean }[];
  maxTotal: number;
  gotTotal: number;
  percentage: number;
  grade: string;
}

interface ExamsData {
  exams: { id: string; name: string; exam_type: string; status: string; class_name: string; subject_count: number }[];
  classes: { id: string; name: string }[];
  subjects: { id: string; name: string }[];
  detail: {
    exam: { id: string; name: string; class_name: string; status: string; exam_type: string };
    examSubjects: { id: string; subject_name: string; max_marks: number }[];
    students: { id: string; full_name: string; roll_no: number | null; section_name: string | null }[];
    marks: { exam_subject_id: string; student_id: string; marks_obtained: number | null; is_absent: number }[];
    reportCards: ReportCard[];
  } | null;
}

export default function ExamsPage() {
  const { can, toast } = useApp();
  const [data, setData] = useState<ExamsData | null>(null);
  const [selectedExam, setSelectedExam] = useState("");
  const [selectedSubj, setSelectedSubj] = useState("");
  const [tab, setTab] = useState<"marks" | "cards">("cards");
  const [draft, setDraft] = useState<Record<string, { val: string; absent: boolean }>>({});
  const [examInput, setExamInput] = useState("");
  const [subjInput, setSubjInput] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const requestId = useRef(0);
  const [form, setForm] = useState({ name: "", className: "", examType: "unit_test", startDate: todayISO(), maxMarks: "100", subjectIds: [] as string[] });

  const load = useCallback(async (exId?: string) => {
    const request = ++requestId.current;
    const qs = exId ? `?examId=${exId}` : "";
    const res = await fetch(`/api/v1/exams${qs}`, { cache: "no-store" });
    if (!res.ok) return;
    const d: ExamsData = await res.json();
    if (request !== requestId.current) return;
    setData(d);
    const activeExamId = d.detail?.exam.id || "";
    setSelectedExam(activeExamId);
    const activeExam = d.exams.find((ex) => ex.id === activeExamId);
    setExamInput(activeExam ? `${activeExam.name} (${activeExam.class_name})` : "");
    const nextSubj = d.detail?.examSubjects.find((x) => x.id === selectedSubj) || d.detail?.examSubjects[0];
    setSelectedSubj(nextSubj?.id || "");
    setSubjInput(nextSubj ? `${nextSubj.subject_name} (Max ${nextSubj.max_marks})` : "");
  }, [selectedSubj]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (data?.detail && selectedSubj) {
      const next: Record<string, { val: string; absent: boolean }> = {};
      for (const st of data.detail.students) {
        const mk = data.detail.marks.find((m) => m.exam_subject_id === selectedSubj && m.student_id === st.id);
        next[st.id] = { val: mk?.marks_obtained !== null && mk?.marks_obtained !== undefined ? String(mk.marks_obtained) : "", absent: Boolean(mk?.is_absent) };
      }
      setDraft(next);
    }
  }, [data, selectedSubj]);

  async function saveMarks() {
    if (!selectedSubj || !data?.detail) return;
    const entries = data.detail.students.map((st) => ({
      studentId: st.id,
      marksObtained: draft[st.id]?.absent || draft[st.id]?.val === "" ? null : Number(draft[st.id]?.val),
      isAbsent: Boolean(draft[st.id]?.absent),
    }));
    const res = await fetch("/api/v1/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_marks", examSubjectId: selectedSubj, entries }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not save marks", "error");
    toast("Marks saved to MySQL!");
    void load(selectedExam);
  }

  async function setStatus(status: "draft" | "approved" | "published") {
    if (!data?.detail) return;
    const res = await fetch("/api/v1/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_status", examId: data.detail.exam.id, status }),
    });
    if (!res.ok) return toast("Could not update status", "error");
    toast(`Exam marked ${status}`);
    void load(selectedExam);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const className = form.className.trim();
    if (!className) return toast("Enter a class name.", "error");
    const matchedClass = data?.classes.find((c) => c.name.toLowerCase() === className.toLowerCase());
    const normalizedType = form.examType.trim().toLowerCase().replace(/[\s-]+/g, "_");
    const examType = ["unit_test", "monthly_test", "half_yearly", "annual", "practical"].includes(normalizedType)
      ? normalizedType
      : "unit_test";
    const res = await fetch("/api/v1/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_exam",
        name: form.name,
        ...(matchedClass ? { classId: matchedClass.id } : { className }),
        examType,
        startDate: form.startDate,
        subjectIds: form.subjectIds,
        maxMarks: Number(form.maxMarks),
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Create exam failed", "error");
    toast("Exam created");
    setCreateOpen(false);
    setForm((p) => ({ ...p, name: "", className: "" }));
    setSelectedExam(j.id);
    setData(null);
    void load(j.id);
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Examinations"
        title="Exams, Marks & Report Cards"
        subtitle="Enter subject marks, calculate grades automatically, publish results to the Parent Portal, and print clean report cards."
        onBack={tab !== "cards" ? () => setTab("cards") : undefined}
        backLabel={tab !== "cards" ? "Back to Cards" : "Back"}
        actions={
          <>
            <button onClick={() => window.print()} className="button-secondary inline-flex items-center gap-2 text-[14px]">
              <Printer className="w-4 h-4" /> Print cards
            </button>
            {can("results.publish") && (
              <button onClick={() => setCreateOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
                <Plus className="w-4 h-4" /> New exam
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 no-print">
        <div className="flex gap-2">
          <button onClick={() => setTab("cards")} className={`px-4 py-2 rounded-full text-[13.5px] font-semibold ${tab === "cards" ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"}`}>Report Cards</button>
          <button onClick={() => setTab("marks")} className={`px-4 py-2 rounded-full text-[13.5px] font-semibold ${tab === "marks" ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"}`}>Enter Marks</button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <input
              aria-label="Examination"
              list="exam-picker-options"
              className="input-light w-56"
              placeholder="Choose exam…"
              value={examInput}
              onChange={(e) => {
                const v = e.target.value;
                setExamInput(v);
                const match = data?.exams.find((ex) => `${ex.name} (${ex.class_name})`.toLowerCase() === v.trim().toLowerCase() || ex.name.toLowerCase() === v.trim().toLowerCase());
                if (match && match.id !== selectedExam) {
                  setSelectedExam(match.id);
                  setData(null);
                  void load(match.id);
                }
              }}
            />
            <datalist id="exam-picker-options">
              {data?.exams.map((ex) => <option key={ex.id} value={`${ex.name} (${ex.class_name})`} />)}
            </datalist>
          </div>
          {data?.detail && <StatusPill status={data.detail.exam.status} />}
          {can("results.publish") && data?.detail?.exam.status !== "published" && (
            <button onClick={() => void setStatus("published")} className="button-primary text-[13px] min-h-[36px] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Publish results
            </button>
          )}
        </div>
      </div>

      {tab === "marks" && data?.detail && (
        <div className="card-light overflow-hidden">
          <div className="p-4 bg-canvas-lavender/60 border-b border-hairline-light flex flex-wrap items-center justify-between gap-3">
            <div>
              <input
                aria-label="Exam subject"
                list="exam-subject-picker-options"
                className="input-light w-56"
                placeholder="Choose subject…"
                value={subjInput}
                onChange={(e) => {
                  const v = e.target.value;
                  setSubjInput(v);
                  const match = data.detail?.examSubjects.find((es) => `${es.subject_name} (Max ${es.max_marks})`.toLowerCase() === v.trim().toLowerCase() || es.subject_name.toLowerCase() === v.trim().toLowerCase());
                  if (match) setSelectedSubj(match.id);
                }}
              />
              <datalist id="exam-subject-picker-options">
                {data.detail.examSubjects.map((es) => <option key={es.id} value={`${es.subject_name} (Max ${es.max_marks})`} />)}
              </datalist>
            </div>
            {can("marks.enter") && (
              <button onClick={() => void saveMarks()} className="button-primary text-[13.5px] min-h-[38px] inline-flex items-center gap-2">
                <Save className="w-4 h-4" /> Save marks
              </button>
            )}
          </div>
          <div className="divide-y divide-hairline-soft">
            {data.detail.students.map((st) => {
              const row = draft[st.id] || { val: "", absent: false };
              return (
                <div key={st.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink">{st.full_name}</p>
                    <p className="text-[12px] text-ink-muted60">Section {st.section_name || "—"} · Roll {st.roll_no ?? "—"}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-[13px] text-ink-muted60 flex items-center gap-1.5">
                      <input type="checkbox" checked={row.absent} onChange={(e) => setDraft((p) => ({ ...p, [st.id]: { ...row, absent: e.target.checked } }))} /> Absent
                    </label>
                    <input
                      type="number"
                      disabled={row.absent || !can("marks.enter")}
                      className="input-light w-24 text-center tabular-nums"
                      value={row.val}
                      onChange={(e) => setDraft((p) => ({ ...p, [st.id]: { ...row, val: e.target.value } }))}
                      placeholder="0"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "cards" && data?.detail && (
        <div className="grid md:grid-cols-2 gap-5">
          {data.detail.reportCards.map((rc) => (
            <div key={rc.studentId} className="card-light p-6 print-sheet">
              <div className="flex items-start justify-between border-b border-hairline-light pb-3 mb-4">
                <div>
                  <p className="eyebrow text-primary text-[11px]">{data.detail!.exam.name}</p>
                  <h3 className="text-[19px] font-bold text-ink mt-0.5">{rc.fullName}</h3>
                  <p className="text-[12.5px] text-ink-muted60">{data.detail!.exam.class_name} {rc.sectionName} · Roll {rc.rollNo ?? "—"} · {rc.admissionNo}</p>
                </div>
                <div className="text-right">
                  <div className="text-[26px] font-bold text-primary-deep leading-none">{rc.grade}</div>
                  <div className="text-[12.5px] font-semibold text-ink-muted60 tabular-nums mt-1">{rc.percentage}%</div>
                </div>
              </div>
              <table className="w-full text-[13.5px]">
                <tbody className="divide-y divide-hairline-soft">
                  {rc.subjects.map((sub) => (
                    <tr key={sub.subjectName}>
                      <td className="py-2 text-ink">{sub.subjectName}</td>
                      <td className="py-2 text-right tabular-nums font-semibold">
                        {sub.isAbsent ? "Absent" : `${sub.obtained ?? "—"} / ${sub.maxMarks}`}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold text-ink bg-canvas-lavender/60">
                    <td className="py-2 px-2 rounded-l-lg">Total</td>
                    <td className="py-2 px-2 text-right tabular-nums rounded-r-lg">{rc.gotTotal} / {rc.maxTotal}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      <Modal open={createOpen} title="Create Examination" subtitle="Enter class, exam type, subjects, and max marks." onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <input required className="input-light" placeholder="e.g. Half-Yearly Exam 2026" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <label className="block text-[13px] font-semibold text-ink-muted80">Exam start date
            <input type="date" className="input-light mt-1" value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} />
          </label>
          <div className="grid sm:grid-cols-3 gap-2.5">
            <div>
              <input
                aria-label="Class"
                list="exam-class-options"
                required
                maxLength={60}
                className="input-light"
                placeholder="Class (e.g. Class 5)"
                value={form.className}
                onChange={(e) => setForm({ ...form, className: e.target.value })}
              />
              <datalist id="exam-class-options">
                {data?.classes.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
            </div>
            <div>
              <input
                aria-label="Exam type"
                list="exam-type-options"
                className="input-light"
                placeholder="e.g. unit_test, annual"
                value={form.examType}
                onChange={(e) => setForm({ ...form, examType: e.target.value })}
              />
              <datalist id="exam-type-options">
                <option value="unit_test" />
                <option value="monthly_test" />
                <option value="half_yearly" />
                <option value="annual" />
                <option value="practical" />
              </datalist>
            </div>
            <input type="number" className="input-light" value={form.maxMarks} onChange={(e) => setForm({ ...form, maxMarks: e.target.value })} placeholder="Max marks" />
          </div>
          <div>
            <p className="text-[12.5px] font-semibold text-ink-muted80 mb-2">Subjects *</p>
            <div className="flex flex-wrap gap-2">
              {data?.subjects.map((sub) => {
                const picked = form.subjectIds.includes(sub.id);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        subjectIds: picked ? p.subjectIds.filter((id) => id !== sub.id) : [...p.subjectIds, sub.id],
                      }))
                    }
                    className={`px-3 py-1.5 rounded-full text-[13px] font-semibold border ${picked ? "bg-primary text-white border-primary" : "bg-white border-hairline-light text-ink-muted80"}`}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Create exam</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
