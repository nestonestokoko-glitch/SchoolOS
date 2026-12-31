"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { UserPlus, Search, Upload, Download, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { EmptyState, Modal, PageHeader, StatusPill } from "@/components/UI";
import { todayISO } from "@/lib/format";

interface StudentRow {
  id: string;
  admission_no: string;
  full_name: string;
  roll_no: number | null;
  status: string;
  class_name: string | null;
  section_name: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
}

interface AcademicOpt {
  classes: { id: string; name: string }[];
  sections: { id: string; class_id: string; name: string }[];
}

export default function StudentsPage() {
  const { can, toast } = useApp();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [opts, setOpts] = useState<AcademicOpt>({ classes: [], sections: [] });
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("active");
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const listRequest = useRef(0);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    "admissionNo,fullName,className,sectionName,rollNo,gender,guardianName,guardianPhone\nSVM-2026-099,Arjun Kumar,Class 5,A,12,Male,Dinesh Kumar,9431008899"
  );
  const [form, setForm] = useState({
    admissionNo: "",
    fullName: "",
    dob: "",
    gender: "Male",
    bloodGroup: "",
    classId: "",
    sectionId: "",
    rollNo: "",
    penNo: "",
    guardianName: "",
    guardianPhone: "",
    guardianRelation: "Father",
    address: "",
  });

  const load = useCallback(async () => {
    const request = ++listRequest.current;
    setLoading(true);
    setListError("");
    const qs = new URLSearchParams({ status, ...(search ? { q: search } : {}), ...(classId ? { classId } : {}) });
    try {
      const res = await fetch(`/api/v1/students?${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load students.");
      if (request === listRequest.current) setStudents(data.students || []);
    } catch (error) {
      if (request === listRequest.current) setListError(error instanceof Error ? error.message : "Could not load students.");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [status, search, classId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    setOptionsLoading(true);
    setOptionsError("");
    void (async () => {
      try {
        const res = await fetch("/api/v1/students/options", { cache: "no-store", signal: controller.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load classes and sections.");
        if (controller.signal.aborted) return;
        setOpts({ classes: data.classes || [], sections: data.sections || [] });
        setForm((prev) => {
          const validClass = data.classes?.some((c: AcademicOpt["classes"][number]) => c.id === prev.classId);
          const validSection = data.sections?.some((s: AcademicOpt["sections"][number]) => s.id === prev.sectionId && s.class_id === prev.classId);
          return { ...prev, classId: validClass ? prev.classId : "", sectionId: validClass && validSection ? prev.sectionId : "" };
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          setOpts({ classes: [], sections: [] });
          setOptionsError(error instanceof Error ? error.message : "Could not load classes and sections.");
        }
      } finally {
        if (!controller.signal.aborted) setOptionsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [addOpen, optionsRetry]);

  useEffect(() => {
    if (can("students.create") && new URLSearchParams(window.location.search).get("create") === "1") {
      setAddOpen(true);
      window.history.replaceState(window.history.state, "", "/students");
    }
  }, [can]);

  const sectionsForClass = opts.sections.filter((s) => s.class_id === form.classId);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !form.classId || !sectionsForClass.some((s) => s.id === form.sectionId)) {
      return toast("Select a class and a section belonging to that class.", "error");
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v1/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          rollNo: form.rollNo ? Number(form.rollNo) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return toast(data.error || "Failed to add student", "error");
      toast("Student added successfully");
      setAddOpen(false);
      setForm((f) => ({ ...f, admissionNo: "", fullName: "", dob: "", classId: "", sectionId: "", rollNo: "", penNo: "", guardianName: "", guardianPhone: "", address: "" }));
      void load();
    } catch {
      toast("Could not save the student. Check your connection and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return toast("Paste a header row plus at least one student row.", "error");
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(",").map((c) => c.trim());
      return {
        admissionNo: cols[0] || "",
        fullName: cols[1] || "",
        className: cols[2] || "",
        sectionName: cols[3] || "A",
        rollNo: cols[4] ? Number(cols[4]) : null,
        gender: cols[5] || null,
        guardianName: cols[6] || "",
        guardianPhone: cols[7] || "",
      };
    });
    const res = await fetch("/api/v1/students/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error || "Import failed", "error");
    toast(`Imported ${data.imported} student(s) (${data.skipped?.length || 0} skipped)`);
    setImportOpen(false);
    void load();
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Student Management"
        title="Students & Guardians"
        subtitle="Manage admissions, sibling-linked guardian contacts, profiles, CSV imports, and archived history."
        actions={
          <>
            {can("reports.export") && (
              <a href="/api/v1/reports?type=students&format=csv" className="button-secondary inline-flex items-center gap-2 text-[14px]">
                <Download className="w-4 h-4" /> Export CSV
              </a>
            )}
            {can("students.create") && (
              <>
                <button onClick={() => setImportOpen(true)} className="button-secondary inline-flex items-center gap-2 text-[14px]">
                  <Upload className="w-4 h-4" /> Import CSV
                </button>
                <button onClick={() => setAddOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
                  <UserPlus className="w-4 h-4" /> Add student
                </button>
              </>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <div className="card-light p-4 mb-5 grid sm:grid-cols-[1fr_200px_160px] gap-3">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-ink-muted48 absolute left-3.5" />
          <input
            className="input-light pl-10"
            placeholder="Search by name, admission no., or guardian phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input-light" value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">All classes</option>
          {opts.classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select className="input-light" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">Active</option>
          <option value="transferred">Transferred</option>
          <option value="archived">Archived</option>
          <option value="all">All statuses</option>
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="card-light p-8 text-center text-ink-muted60 text-[14px]">Loading students…</div>
      ) : listError ? (
        <div role="alert" className="card-light p-6 text-center">
          <p>{listError}</p>
          <button type="button" className="button-secondary mt-3" onClick={() => void load()}>Retry</button>
        </div>
      ) : students.length === 0 ? (
        <EmptyState
          title="No students match your filters"
          description="Add your first student or import a CSV spreadsheet from Excel to get started."
          action={
            can("students.create") ? (
              <button onClick={() => setAddOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
                <UserPlus className="w-4 h-4" /> Add student
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="card-light overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-hairline-light bg-canvas-lavender/60 text-[12px] uppercase tracking-wider text-ink-muted60">
                  <th className="py-3 px-4">Adm No.</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Roll</th>
                  <th className="py-3 px-4">Guardian</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft text-[14.5px]">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-canvas-lavender/40 transition">
                    <td className="py-3 px-4 font-mono text-[13px] text-ink-muted80 tabular-nums">{s.admission_no}</td>
                    <td className="py-3 px-4 font-semibold text-ink">{s.full_name}</td>
                    <td className="py-3 px-4 text-ink-muted80">
                      {s.class_name || "—"} {s.section_name ? `(${s.section_name})` : ""}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-ink-muted60">{s.roll_no ?? "—"}</td>
                    <td className="py-3 px-4">
                      <div className="text-ink">{s.guardian_name || "—"}</div>
                      <div className="text-[12px] text-ink-muted60 tabular-nums">{s.guardian_phone || ""}</div>
                    </td>
                    <td className="py-3 px-4"><StatusPill status={s.status} /></td>
                    <td className="py-3 px-4 text-right">
                      <Link href={`/students/${s.id}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                        Profile <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Student Modal */}
      <Modal
        open={addOpen}
        title="Add New Student"
        subtitle="If the guardian phone already exists in your school, siblings link automatically."
        onClose={() => setAddOpen(false)}
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="student-admission" className="text-[12.5px] font-semibold text-ink-muted80">Admission No *</label>
              <input id="student-admission" required className="input-light mt-1" value={form.admissionNo} onChange={(e) => setForm({ ...form, admissionNo: e.target.value })} placeholder="SVM-2026-015" />
            </div>
            <div>
              <label htmlFor="student-name" className="text-[12.5px] font-semibold text-ink-muted80">Full Name *</label>
              <input id="student-name" required minLength={2} className="input-light mt-1" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Student full name" />
            </div>
            <div>
              <label htmlFor="student-class" className="text-[12.5px] font-semibold text-ink-muted80">Class *</label>
              <select
                id="student-class"
                required
                disabled={optionsLoading || !!optionsError || !opts.classes.length}
                className="input-light mt-1"
                value={form.classId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setForm((previous) => ({ ...previous, classId: cid, sectionId: "" }));
                }}
              >
                <option value="">{optionsLoading ? "Loading classes…" : "Select a class"}</option>
                {opts.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="student-section" className="text-[12.5px] font-semibold text-ink-muted80">Section *</label>
              <select id="student-section" required disabled={optionsLoading || !form.classId || !sectionsForClass.length} aria-describedby="student-section-help" className="input-light mt-1" value={form.sectionId} onChange={(e) => setForm((previous) => ({ ...previous, sectionId: e.target.value }))}>
                <option value="">{!form.classId ? "Select a class first" : sectionsForClass.length ? "Select a section" : "No sections available"}</option>
                {sectionsForClass.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <p id="student-section-help" className="mt-1 text-[12px] text-ink-muted60">
                {form.classId && !sectionsForClass.length ? "Add a section in Academics before saving." : "Sections are filtered by the selected class."}
                {form.classId && !sectionsForClass.length && can("academics.manage") && <> <Link href="/academics" className="underline">Open Academics</Link></>}
              </p>
            </div>
            <div>
              <label htmlFor="student-roll" className="text-[12.5px] font-semibold text-ink-muted80">Roll No</label>
              <input id="student-roll" type="number" min="1" step="1" className="input-light mt-1" value={form.rollNo} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} placeholder="e.g. 6" />
            </div>
            <div>
              <label htmlFor="student-dob" className="text-[12.5px] font-semibold text-ink-muted80">Date of Birth</label>
              <input id="student-dob" type="date" max={todayISO()} className="input-light mt-1" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
            </div>
            <div>
              <label htmlFor="student-guardian" className="text-[12.5px] font-semibold text-ink-muted80">Guardian Name *</label>
              <input id="student-guardian" required minLength={2} className="input-light mt-1" value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} placeholder="Parent / guardian name" />
            </div>
            <div>
              <label htmlFor="student-phone" className="text-[12.5px] font-semibold text-ink-muted80">Guardian Phone *</label>
              <input id="student-phone" type="tel" required minLength={6} className="input-light mt-1" value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} placeholder="10-digit mobile" />
            </div>
            <div>
              <label htmlFor="student-relation" className="text-[12.5px] font-semibold text-ink-muted80">Relationship</label>
              <select id="student-relation" className="input-light mt-1" value={form.guardianRelation} onChange={(e) => setForm({ ...form, guardianRelation: e.target.value })}>
                <option>Father</option>
                <option>Mother</option>
                <option>Guardian</option>
              </select>
            </div>
            <div>
              <label className="text-[12.5px] font-semibold text-ink-muted80">PEN / APAAR ID (optional)</label>
              <input className="input-light mt-1" value={form.penNo} onChange={(e) => setForm({ ...form, penNo: e.target.value })} />
            </div>
          </div>
          {optionsError && <div role="alert" className="text-[14px] text-red-700">{optionsError} <button type="button" className="underline" onClick={() => setOptionsRetry((n) => n + 1)}>Retry</button></div>}
          {!optionsLoading && !optionsError && !opts.classes.length && <p role="status" className="text-[14px]">No classes are available. Create a class and section in Academics first. {can("academics.manage") && <Link href="/academics" className="underline">Open Academics</Link>}</p>}
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" disabled={saving || optionsLoading || !!optionsError || !form.classId || !sectionsForClass.some((s) => s.id === form.sectionId)} className="button-primary disabled:opacity-50 disabled:cursor-not-allowed">{saving ? "Saving…" : "Save student"}</button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        title="Bulk Import Students (CSV)"
        subtitle="Paste rows exported from Excel as CSV. Missing classes/sections are created automatically."
        onClose={() => setImportOpen(false)}
      >
        <form onSubmit={handleImport} className="space-y-4">
          <textarea
            rows={8}
            className="input-light font-mono text-[12.5px]"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={() => setImportOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Import into MySQL</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
