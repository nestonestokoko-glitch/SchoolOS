"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { EmptyState, Modal, PageHeader } from "@/components/UI";
import { formatDate, todayISO } from "@/lib/format";

interface HWData {
  items: { id: string; title: string; instructions: string; due_date: string; class_name: string; section_name: string; subject_name: string; teacher_name: string | null }[];
  classes: { id: string; name: string }[];
  sections: { id: string; class_id: string; class_name: string; section_name: string }[];
  subjects: { id: string; name: string }[];
}

export default function HomeworkPage() {
  const { can, toast } = useApp();
  const [data, setData] = useState<HWData | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ classId: "", sectionName: "", subjectId: "", title: "", instructions: "", dueDate: todayISO() });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/homework", { cache: "no-store" });
    if (res.ok) {
      const d: HWData = await res.json();
      setData(d);
      setForm((p) => ({ ...p, classId: p.classId || d.classes?.[0]?.id || "", subjectId: p.subjectId || d.subjects[0]?.id || "" }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sectionsForClass = (data?.sections || []).filter((s) => s.class_id === form.classId);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    const sectionName = form.sectionName.trim();
    if (!form.classId || !sectionName) {
      return toast("Select a class and enter a section.", "error");
    }
    const res = await fetch("/api/v1/homework", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, sectionName }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not post homework", "error");
    toast("Homework assigned!");
    setOpen(false);
    setForm((p) => ({ ...p, sectionName: "", title: "", instructions: "" }));
    void load();
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Assignments"
        title="Homework & Daily Tasks"
        subtitle="Share homework straight to the right class section so parents and students see it immediately."
        actions={
          can("homework.manage") ? (
            <button onClick={() => setOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
              <Plus className="w-4 h-4" /> Assign homework
            </button>
          ) : undefined
        }
      />

      {!data || data.items.length === 0 ? (
        <EmptyState title="No homework posted yet" description="Assign a worksheet or reading task for a class section." />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {data.items.map((h) => (
            <div key={h.id} className="card-light p-6">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-canvas-chip text-primary-deep text-[12px] font-semibold">
                  {h.class_name} {h.section_name} · {h.subject_name}
                </span>
                <span className="text-[12.5px] font-semibold text-ink-muted60 tabular-nums">Due {formatDate(h.due_date)}</span>
              </div>
              <h3 className="text-[18px] font-bold text-ink">{h.title}</h3>
              <p className="text-[14.5px] text-ink-muted60 mt-1.5 leading-relaxed whitespace-pre-wrap">{h.instructions}</p>
              <p className="text-[12px] text-ink-muted48 mt-4">Posted by {h.teacher_name || "Teacher"}</p>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} title="Assign Homework" onClose={() => setOpen(false)}>
        <form onSubmit={onCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <select aria-label="Class" required className="input-light" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
              <option value="">Select class</option>
              {data?.classes?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div>
              <input
                aria-label="Section"
                list="homework-section-options"
                required
                maxLength={30}
                className="input-light"
                placeholder="Section (e.g. A, B, C, D)"
                value={form.sectionName}
                onChange={(e) => setForm({ ...form, sectionName: e.target.value })}
              />
              <datalist id="homework-section-options">
                {sectionsForClass.map((s) => <option key={s.id} value={s.section_name} />)}
              </datalist>
            </div>
          </div>
          <select aria-label="Subject" required className="input-light" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
            {data?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input required className="input-light" placeholder="Homework title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea required rows={4} className="input-light" placeholder="Instructions for students and parents…" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          <div>
            <label htmlFor="homework-due" className="text-[12.5px] font-semibold text-ink-muted80">Due Date</label>
            <input id="homework-due" required type="date" className="input-light mt-1" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Post homework</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
