"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { Modal, PageHeader, StatusPill } from "@/components/UI";
import { todayISO } from "@/lib/format";

interface StaffRow {
  id: string;
  employee_code: string | null;
  full_name: string;
  designation: string;
  department: string | null;
  phone: string | null;
  email: string | null;
  status: string;
  role_names: string | null;
}

export default function StaffPage() {
  const { can, toast } = useApp();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    employeeCode: "",
    designation: "",
    department: "",
    phone: "",
    email: "",
    joiningDate: todayISO(),
    createLogin: true,
    roleCode: "teacher",
    password: "",
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/staff", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setStaff(d.staff || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const roleCode = form.roleCode.trim().toLowerCase();
    if (form.createLogin && !["teacher", "accountant", "administrator", "principal"].includes(roleCode)) {
      return toast("Enter teacher, accountant, administrator, or principal.", "error");
    }
    const res = await fetch("/api/v1/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, ...(form.createLogin ? { roleCode } : { roleCode: undefined }) }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not add staff", "error");
    toast("Staff member saved to MySQL!");
    setOpen(false);
    setForm({ fullName: "", employeeCode: "", designation: "", department: "", phone: "", email: "", joiningDate: todayISO(), createLogin: true, roleCode: "teacher", password: "" });
    void load();
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Team"
        title="Teachers & Staff Directory"
        subtitle="Manage teachers, principals, and accountants. Optionally create their MySQL login right here."
        actions={
          can("staff.manage") ? (
            <button onClick={() => setOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
              <UserPlus className="w-4 h-4" /> Add staff member
            </button>
          ) : undefined
        }
      />

      <div className="card-light overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[14px]">
            <thead>
              <tr className="bg-canvas-lavender/60 border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                <th className="py-3 px-4">Code</th><th className="py-3 px-4">Name</th><th className="py-3 px-4">Designation</th><th className="py-3 px-4">Department</th><th className="py-3 px-4">Contact</th><th className="py-3 px-4">Login Role</th><th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {staff.map((st) => (
                <tr key={st.id}>
                  <td className="py-3 px-4 font-mono text-[12.5px] text-ink-muted60">{st.employee_code || "—"}</td>
                  <td className="py-3 px-4 font-semibold text-ink">{st.full_name}</td>
                  <td className="py-3 px-4 text-ink-muted80">{st.designation}</td>
                  <td className="py-3 px-4 text-ink-muted60">{st.department || "—"}</td>
                  <td className="py-3 px-4">
                    <div className="tabular-nums text-ink">{st.phone || "—"}</div>
                    <div className="text-[12px] text-ink-muted60">{st.email || ""}</div>
                  </td>
                  <td className="py-3 px-4 text-[13px] font-medium text-primary-deep">{st.role_names || "Directory only"}</td>
                  <td className="py-3 px-4"><StatusPill status={st.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} title="Add Staff Member" onClose={() => setOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div className="grid sm:grid-cols-2 gap-3">
            <input required className="input-light" placeholder="Full name *" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <input className="input-light" placeholder="Employee code (EMP-005)" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
            <input required className="input-light" placeholder="Designation *" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
            <input className="input-light" placeholder="Department (Maths / Admin)" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            <input className="input-light" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input type="email" className="input-light" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <label className="text-[13px] font-semibold text-ink-muted80">Joining date
              <input type="date" className="input-light mt-1" value={form.joiningDate} onChange={e => setForm({ ...form, joiningDate: e.target.value })} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-[13.5px] font-medium text-ink-muted80 pt-1">
            <input type="checkbox" checked={form.createLogin} onChange={(e) => setForm({ ...form, createLogin: e.target.checked })} />
            Also create a SchoolOS login account in MySQL
          </label>
          {form.createLogin && (
            <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-[12px] bg-canvas-lavender">
              <div>
                <input
                  aria-label="Staff role"
                  list="staff-role-options"
                  className="input-light"
                  placeholder="Role (e.g. teacher, accountant, principal)"
                  value={form.roleCode}
                  onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
                />
                <datalist id="staff-role-options">
                  <option value="teacher" />
                  <option value="accountant" />
                  <option value="administrator" />
                  <option value="principal" />
                </datalist>
              </div>
              <input required type="password" minLength={8} className="input-light" placeholder="Initial password (8+ chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Save staff</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
