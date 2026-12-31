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
  const [form, setForm] = useState({ className: "", sectionName: "", subjectName: "", title: "", instructions: "", dueDate: todayISO() });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/homework", { cache: "no-store" });
    if (res.ok) {
      const d: HWData = await res.json();
      setData(d);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const matchedClass = (data?.classes || []).find(
    (c) => c.name.toLowerCase() === form.className.trim().toLowerCase()
  );
  const sectionsForClass = matchedClass
    ? (data?.sections || []).filter((s) => s.class_id === matchedClass.id)
    : [];

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    const className = form.className.trim();
    const sectionName = form.sectionName.trim();
    const subjectName = form.subjectName.trim();
    if (!className || !sectionName || !subjectName) {
      return toast("Enter a class, section, and subject.", "error");
    }
    const res = await fetch("/api/v1/homework", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, className, sectionName, subjectName }),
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
            <div>
              <input
                aria-label="Class"
                list="homework-class-options"
                required
                maxLength={60}
                className="input-light"
                placeholder="Class (e.g. Class 5)"
                value={form.className}
                onChange={(e) => setForm({ ...form, className: e.target.value })}
              />
              <datalist id="homework-class-options">
                {data?.classes?.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
            </div>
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
          <div>
            <input
              aria-label="Subject"
              list="homework-subject-options"
              required
              maxLength={80}
              className="input-light"
              placeholder="Subject (e.g. Mathematics, English)"
              value={form.subjectName}
              onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
            />
            <datalist id="homework-subject-options">
              {data?.subjects.map((s) => <option key={s.id} value={s.name} />)}
            </datalist>
          </div>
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
