"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { PageHeader, StatusPill } from "@/components/UI";
import { formatDate } from "@/lib/format";

interface AcademicsData {
  academicYears: { id: string; name: string; start_date: string; end_date: string; is_current: number }[];
  classes: { id: string; name: string; sort_order: number; student_count: number }[];
  sections: { id: string; class_id: string; class_name: string; name: string; room_no: string | null; capacity: number; class_teacher_name: string | null; student_count: number }[];
  subjects: { id: string; name: string; code: string | null }[];
  calendarDays: { id: string; day_date: string; day_type: string; title: string }[];
  staffList: { id: string; full_name: string; designation: string }[];
}

export default function AcademicsPage() {
  const { can, toast } = useApp();
  const [data, setData] = useState<AcademicsData | null>(null);
  const [tab, setTab] = useState<"classes" | "subjects" | "years" | "calendar">("classes");
  const [clsName, setClsName] = useState("");
  const [secForm, setSecForm] = useState({ className: "", name: "", roomNo: "", teacherName: "" });
  const [subjForm, setSubjForm] = useState({ name: "", code: "" });
  const [yearForm, setYearForm] = useState({ name: "2027-28", startDate: "2027-04-01", endDate: "2028-03-31", isCurrent: false });
  const [holForm, setHolForm] = useState({ dayDate: "", dayType: "holiday", title: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/academics", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setData(d);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(payload: Record<string, unknown>, okMsg: string) {
    const res = await fetch("/api/v1/academics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Action failed", "error");
    toast(okMsg);
    void load();
  }

  const manage = can("academics.manage");

  return (
    <AppShell>
      <PageHeader
        eyebrow="Academic Structure"
        title="Classes, Subjects & Calendar"
        subtitle="Configure academic sessions, sections, subjects, and holidays. Holidays automatically lock regular attendance."
        onBack={tab !== "classes" ? () => setTab("classes") : undefined}
        backLabel={tab !== "classes" ? "Back to Classes" : "Back"}
      />

      <div className="flex flex-wrap gap-2 mb-5">
        {([
          ["classes", "Classes & Sections"],
          ["subjects", "Subjects"],
          ["years", "Academic Years"],
          ["calendar", "Holidays & Calendar"],
        ] as const).map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-full text-[13.5px] font-semibold transition ${
              tab === k ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80 hover:bg-canvas-lavender"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === "classes" && (
        <div className="grid lg:grid-cols-[1.3fr_1fr] gap-5">
          <div className="card-light p-6">
            <h2 className="text-[18px] font-bold text-ink mb-4">All Classes & Sections</h2>
            <div className="space-y-4">
              {data?.classes.map((c) => (
                <div key={c.id} className="p-4 rounded-[14px] bg-canvas-lavender border border-hairline-light">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-[16px] font-bold text-ink">{c.name}</h3>
                    <span className="text-[12.5px] font-semibold text-primary-deep tabular-nums">{c.student_count} students</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.sections.filter((s) => s.class_id === c.id).map((s) => (
                      <div key={s.id} className="bg-white border border-hairline-light rounded-[10px] px-3 py-1.5 text-[13px]">
                        <span className="font-semibold text-ink">Section {s.name}</span>
                        {s.room_no && <span className="text-ink-muted48"> · {s.room_no}</span>}
                        <span className="text-ink-muted60 tabular-nums"> ({s.student_count}/{s.capacity})</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {manage && (
            <div className="space-y-5">
              <form
                className="card-light p-5 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act({ action: "create_class", name: clsName, sortOrder: (data?.classes.length || 0) + 1 }, "Class created");
                  setClsName("");
                }}
              >
                <h3 className="font-bold text-ink">Add Class</h3>
                <input required className="input-light" placeholder="e.g. Class 9" value={clsName} onChange={(e) => setClsName(e.target.value)} />
                <button className="button-primary inline-flex items-center gap-2 text-[14px]"><Plus className="w-4 h-4" /> Add class</button>
              </form>

              <form
                className="card-light p-5 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const className = secForm.className.trim();
                  if (!className) return toast("Enter a class name.", "error");
                  const matchedClass = data?.classes.find((c) => c.name.toLowerCase() === className.toLowerCase());
                  const matchedTeacher = secForm.teacherName.trim()
                    ? data?.staffList.find((st) => st.full_name.toLowerCase() === secForm.teacherName.trim().toLowerCase())
                    : null;
                  void act({
                    action: "create_section",
                    ...(matchedClass ? { classId: matchedClass.id } : { className }),
                    name: secForm.name,
                    roomNo: secForm.roomNo,
                    classTeacherStaffId: matchedTeacher?.id || null,
                  }, "Section added");
                  setSecForm((p) => ({ ...p, name: "", roomNo: "", teacherName: "" }));
                }}
              >
                <h3 className="font-bold text-ink">Add Section</h3>
                <input
                  required
                  list="academics-class-options"
                  maxLength={60}
                  className="input-light"
                  placeholder="Class (e.g. Class 5, Class 9)"
                  value={secForm.className}
                  onChange={(e) => setSecForm({ ...secForm, className: e.target.value })}
                />
                <datalist id="academics-class-options">
                  {data?.classes.map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
                <div className="grid grid-cols-2 gap-2.5">
                  <input required maxLength={30} className="input-light" placeholder="e.g. A, B, C, D" value={secForm.name} onChange={(e) => setSecForm({ ...secForm, name: e.target.value })} />
                  <input className="input-light" placeholder="Room (R-105)" value={secForm.roomNo} onChange={(e) => setSecForm({ ...secForm, roomNo: e.target.value })} />
                </div>
                <input
                  list="academics-teacher-options"
                  className="input-light"
                  placeholder="Class teacher name (optional)"
                  value={secForm.teacherName}
                  onChange={(e) => setSecForm({ ...secForm, teacherName: e.target.value })}
                />
                <datalist id="academics-teacher-options">
                  {data?.staffList.map((st) => <option key={st.id} value={st.full_name} />)}
                </datalist>
                <button className="button-primary inline-flex items-center gap-2 text-[14px]"><Plus className="w-4 h-4" /> Add section</button>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === "subjects" && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="card-light p-6">
            <h2 className="text-[18px] font-bold text-ink mb-4">Subjects</h2>
            <div className="divide-y divide-hairline-soft">
              {data?.subjects.map((sub) => (
                <div key={sub.id} className="py-2.5 flex justify-between text-[14.5px]">
                  <span className="font-semibold text-ink">{sub.name}</span>
                  <span className="font-mono text-[12.5px] text-primary-deep bg-canvas-chip px-2 py-0.5 rounded-md">{sub.code || "—"}</span>
                </div>
              ))}
            </div>
          </div>
          {manage && (
            <form
              className="card-light p-6 space-y-3 h-fit"
              onSubmit={(e) => {
                e.preventDefault();
                void act({ action: "create_subject", ...subjForm }, "Subject added");
                setSubjForm({ name: "", code: "" });
              }}
            >
              <h3 className="font-bold text-ink">Add Subject</h3>
              <input required className="input-light" placeholder="Subject name (e.g. Computer Science)" value={subjForm.name} onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })} />
              <input className="input-light" placeholder="Short code (e.g. CS)" value={subjForm.code} onChange={(e) => setSubjForm({ ...subjForm, code: e.target.value })} />
              <button className="button-primary inline-flex items-center gap-2 text-[14px]"><Plus className="w-4 h-4" /> Save subject</button>
            </form>
          )}
        </div>
      )}

      {tab === "years" && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="card-light p-6">
            <h2 className="text-[18px] font-bold text-ink mb-4">Academic Years</h2>
            <div className="space-y-3">
              {data?.academicYears.map((y) => (
                <div key={y.id} className="p-4 rounded-[14px] bg-canvas-lavender flex items-center justify-between">
                  <div>
                    <p className="font-bold text-ink">{y.name}</p>
                    <p className="text-[13px] text-ink-muted60 tabular-nums">{formatDate(y.start_date)} – {formatDate(y.end_date)}</p>
                  </div>
                  {Boolean(y.is_current) && <StatusPill status="active" label="Current" />}
                </div>
              ))}
            </div>
          </div>
          {manage && (
            <form
              className="card-light p-6 space-y-3 h-fit"
              onSubmit={(e) => {
                e.preventDefault();
                void act({ action: "create_year", ...yearForm }, "Academic year created");
              }}
            >
              <h3 className="font-bold text-ink">Add Academic Year</h3>
              <input required className="input-light" value={yearForm.name} onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })} placeholder="2027-28" />
              <div className="grid grid-cols-2 gap-2.5">
                <input required type="date" className="input-light" value={yearForm.startDate} onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })} />
                <input required type="date" className="input-light" value={yearForm.endDate} onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-[14px] text-ink-muted80">
                <input type="checkbox" checked={yearForm.isCurrent} onChange={(e) => setYearForm({ ...yearForm, isCurrent: e.target.checked })} />
                Mark as active academic year
              </label>
              <button className="button-primary inline-flex items-center gap-2 text-[14px]"><Plus className="w-4 h-4" /> Save year</button>
            </form>
          )}
        </div>
      )}

      {tab === "calendar" && (
        <div className="grid md:grid-cols-2 gap-5">
          <div className="card-light p-6">
            <h2 className="text-[18px] font-bold text-ink mb-4">Holidays & School Events</h2>
            <div className="divide-y divide-hairline-soft">
              {data?.calendarDays.map((h) => (
                <div key={h.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink">{h.title}</p>
                    <p className="text-[12.5px] text-ink-muted60 tabular-nums">{formatDate(h.day_date)} · {h.day_type}</p>
                  </div>
                  {manage && (
                    <button
                      onClick={() => void act({ action: "delete_holiday", id: h.id }, "Removed calendar entry")}
                      className="p-2 rounded-full hover:bg-rose-50 text-rose-600"
                      aria-label="Delete holiday"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
          {manage && (
            <form
              className="card-light p-6 space-y-3 h-fit"
              onSubmit={(e) => {
                e.preventDefault();
                const rawType = holForm.dayType.trim().toLowerCase().replace(/\s+/g, "_");
                const dayType = ["holiday", "event", "exam_day", "working_override"].includes(rawType) ? rawType : "holiday";
                void act({ action: "create_holiday", dayDate: holForm.dayDate, dayType, title: holForm.title }, "Holiday added");
                setHolForm({ dayDate: "", dayType: "", title: "" });
              }}
            >
              <h3 className="font-bold text-ink">Add Holiday / Event</h3>
              <input required type="date" className="input-light" value={holForm.dayDate} onChange={(e) => setHolForm({ ...holForm, dayDate: e.target.value })} />
              <input
                list="academics-daytype-options"
                className="input-light"
                placeholder="Type (e.g. holiday, event, exam_day)"
                value={holForm.dayType}
                onChange={(e) => setHolForm({ ...holForm, dayType: e.target.value })}
              />
              <datalist id="academics-daytype-options">
                <option value="holiday" />
                <option value="event" />
                <option value="exam_day" />
                <option value="working_override" />
              </datalist>
              <input required className="input-light" placeholder="e.g. Chhath Puja" value={holForm.title} onChange={(e) => setHolForm({ ...holForm, title: e.target.value })} />
              <button className="button-primary inline-flex items-center gap-2 text-[14px]"><Plus className="w-4 h-4" /> Add entry</button>
            </form>
          )}
        </div>
      )}
    </AppShell>
  );
}
