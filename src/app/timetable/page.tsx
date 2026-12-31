"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Printer, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { Modal, PageHeader } from "@/components/UI";
import { dayName } from "@/lib/format";

interface TTData {
  sectionId: string;
  periods: { id: string; period_no: number; label: string; start_time: string; end_time: string }[];
  classes: { id: string; name: string }[];
  sections: { id: string; class_id: string; class_name: string; section_name: string }[];
  subjects: { id: string; name: string }[];
  staff: { id: string; full_name: string }[];
  entries: { id: string; day_of_week: number; period_id: string; subject_name: string; teacher_name: string | null; room_no: string | null }[];
}

export default function TimetablePage() {
  const { can, toast } = useApp();
  const [data, setData] = useState<TTData | null>(null);
  const [className, setClassName] = useState("");
  const [sectionName, setSectionName] = useState("");
  const initialized = useRef(false);
  const [slot, setSlot] = useState<{ dayOfWeek: number; periodId: string } | null>(null);
  const [form, setForm] = useState({ subjectName: "", teacherName: "", roomNo: "" });

  const matchedClass = (data?.classes || []).find(
    (c) => c.name.toLowerCase() === className.trim().toLowerCase()
  );
  const classId = matchedClass?.id || "";
  const sectionsForClass = classId ? (data?.sections || []).filter((s) => s.class_id === classId) : [];
  const matchedSection = sectionsForClass.find(
    (s) => s.section_name.toLowerCase() === sectionName.trim().toLowerCase()
  );
  const sectionId = matchedSection?.id || "";

  const load = useCallback(async (target?: { sectionId?: string; classId?: string; sectionName?: string }) => {
    const tSecId = target?.sectionId !== undefined ? target.sectionId : sectionId;
    const tClassId = target?.classId !== undefined ? target.classId : classId;
    const tSecName = (target?.sectionName !== undefined ? target.sectionName : sectionName).trim();
    const qs = new URLSearchParams();
    if (tSecId) qs.set("sectionId", tSecId);
    else if (initialized.current && (tClassId || className.trim() || tSecName)) {
      if (tClassId) qs.set("classId", tClassId);
      if (tSecName) qs.set("sectionName", tSecName);
    }
    const queryStr = qs.toString();
    const res = await fetch(`/api/v1/timetable${queryStr ? `?${queryStr}` : ""}`, { cache: "no-store" });
    if (!res.ok) return;
    const d: TTData = await res.json();
    setData(d);
    if (!initialized.current) {
      initialized.current = true;
      const firstSec = d.sections.find((s) => s.id === d.sectionId) || d.sections[0];
      if (firstSec) {
        setClassName(firstSec.class_name);
        setSectionName(firstSec.section_name);
      } else if (d.classes[0]) {
        setClassName(d.classes[0].name);
      }
    }
  }, [sectionId, classId, className, sectionName]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveSlot(e: React.FormEvent) {
    e.preventDefault();
    const trimmedClass = className.trim();
    const trimmedSec = sectionName.trim();
    const trimmedSubj = form.subjectName.trim();
    if (!slot || !trimmedClass || !trimmedSec || !trimmedSubj) {
      return toast("Enter a class, section, and subject first.", "error");
    }
    const matchedTeacher = form.teacherName.trim()
      ? data?.staff.find((st) => st.full_name.toLowerCase() === form.teacherName.trim().toLowerCase())
      : null;
    const res = await fetch("/api/v1/timetable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(sectionId ? { sectionId } : { ...(classId ? { classId } : { className: trimmedClass }), sectionName: trimmedSec }),
        dayOfWeek: slot.dayOfWeek,
        periodId: slot.periodId,
        subjectName: trimmedSubj,
        staffId: matchedTeacher?.id || null,
        roomNo: form.roomNo || null,
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Conflict detected", "error");
    toast("Timetable slot saved");
    setSlot(null);
    setForm({ subjectName: "", teacherName: "", roomNo: "" });
    void load({ sectionId: j.sectionId || sectionId, classId, sectionName: trimmedSec });
  }

  async function removeSlot(id: string) {
    const res = await fetch(`/api/v1/timetable?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return toast(data.error || "Could not remove slot", "error");
    }
    toast("Removed slot");
    void load({ sectionId, classId, sectionName });
  }

  const manage = can("timetable.manage");

  return (
    <AppShell>
      <PageHeader
        eyebrow="Schedule"
        title="Class Timetable"
        subtitle="Automatically prevents assigning the same teacher to two different classes during the same period."
        actions={
          <>
            <div>
              <input
                aria-label="Class"
                list="timetable-class-options"
                maxLength={60}
                className="input-light w-40"
                placeholder="Class (e.g. Class 5)"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
              />
              <datalist id="timetable-class-options">
                {data?.classes.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
            </div>
            <input
              aria-label="Section"
              list="timetable-section-options"
              maxLength={30}
              className="input-light w-36"
              placeholder="e.g. A, B, C, D"
              value={sectionName}
              onChange={(e) => setSectionName(e.target.value)}
            />
            <datalist id="timetable-section-options">
              {sectionsForClass.map((s) => <option key={s.id} value={s.section_name} />)}
            </datalist>
            <button onClick={() => window.print()} className="button-secondary inline-flex items-center gap-2 text-[14px]">
              <Printer className="w-4 h-4" /> Print
            </button>
          </>
        }
      />

      <div className="card-light overflow-hidden print-sheet">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-canvas-lavender/70 border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                <th className="py-3 px-4 w-28">Day</th>
                {data?.periods.map((p) => (
                  <th key={p.id} className="py-3 px-3 border-l border-hairline-soft">
                    <div className="text-ink font-bold">{p.label}</div>
                    <div className="text-[11px] font-normal tabular-nums">{p.start_time}–{p.end_time}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {[1, 2, 3, 4, 5, 6].map((dow) => (
                <tr key={dow}>
                  <td className="py-3 px-4 font-bold text-ink bg-canvas-lavender/30">{dayName(dow)}</td>
                  {data?.periods.map((p) => {
                    const entry = data.entries.find((e) => e.day_of_week === dow && e.period_id === p.id);
                    return (
                      <td key={p.id} className="p-2 border-l border-hairline-soft align-top h-[82px]">
                        {entry ? (
                          <div className="h-full rounded-[10px] bg-canvas-lavender border border-primary/15 p-2 group relative">
                            <p className="font-semibold text-ink text-[13px] leading-tight">{entry.subject_name}</p>
                            <p className="text-[11.5px] text-ink-muted60 mt-1">{entry.teacher_name || "TBA"}</p>
                            {entry.room_no && <p className="text-[11px] text-primary-deep font-mono mt-0.5">{entry.room_no}</p>}
                            {manage && (
                              <button
                                onClick={() => void removeSlot(entry.id)}
                                className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-100 text-rose-600 no-print"
                                aria-label="Remove slot"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : manage ? (
                          <button
                            onClick={() => setSlot({ dayOfWeek: dow, periodId: p.id })}
                            className="w-full h-full min-h-[60px] rounded-[10px] border border-dashed border-hairline-light hover:border-primary/50 hover:bg-canvas-lavender/40 text-ink-muted48 flex items-center justify-center no-print"
                            aria-label="Add period slot"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(slot)} title={`Assign Slot — ${slot ? dayName(slot.dayOfWeek) : ""}`} subtitle="Server checks teacher double-booking automatically." onClose={() => setSlot(null)}>
        <form onSubmit={saveSlot} className="space-y-4">
          <div>
            <input
              aria-label="Subject"
              list="timetable-subject-options"
              required
              maxLength={80}
              className="input-light"
              placeholder="Subject (e.g. Mathematics, Science)"
              value={form.subjectName}
              onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
            />
            <datalist id="timetable-subject-options">
              {data?.subjects.map((s) => <option key={s.id} value={s.name} />)}
            </datalist>
          </div>
          <div>
            <input
              aria-label="Teacher"
              list="timetable-teacher-options"
              className="input-light"
              placeholder="Teacher name (optional)"
              value={form.teacherName}
              onChange={(e) => setForm({ ...form, teacherName: e.target.value })}
            />
            <datalist id="timetable-teacher-options">
              {data?.staff.map((st) => <option key={st.id} value={st.full_name} />)}
            </datalist>
          </div>
          <input className="input-light" placeholder="Room number (e.g. R-101)" value={form.roomNo} onChange={(e) => setForm({ ...form, roomNo: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSlot(null)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Save slot</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
