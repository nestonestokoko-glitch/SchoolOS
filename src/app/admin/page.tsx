"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Building2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { KpiCard, Modal, PageHeader, StatusPill } from "@/components/UI";
import { formatDate, formatINR } from "@/lib/format";

interface AdminData {
  schools: {
    id: string;
    name: string;
    board: string;
    city: string | null;
    state: string;
    status: string;
    active_students: number;
    total_users: number;
    plan_name: string | null;
    monthly_price_paise: number | null;
    billing_cycle: string | null;
    renewal_date: string | null;
  }[];
  plans: { id: string; code: string; name: string; monthly_price_paise: number; student_limit: number }[];
  logs: { action: string; summary: string; school_name: string | null; actor_name: string | null; created_at: string }[];
}

export default function AdminPage() {
  const { toast } = useApp();
  const [data, setData] = useState<AdminData | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ schoolName: "", city: "", board: "CBSE", ownerName: "", ownerEmail: "", ownerPassword: "", planCode: "growth" });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/admin", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(schoolId: string, status: string) {
    const res = await fetch("/api/v1/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schoolId, status }),
    });
    if (!res.ok) return toast("Update failed", "error");
    toast(`School marked ${status}`);
    void load();
  }

  async function createSchool(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not provision school", "error");
    toast("New school tenant created in MySQL!");
    setOpen(false);
    setForm({ schoolName: "", city: "", board: "CBSE", ownerName: "", ownerEmail: "", ownerPassword: "", planCode: "growth" });
    void load();
  }

  const totalStudents = data?.schools.reduce((s, x) => s + Number(x.active_students || 0), 0) ?? 0;

  return (
    <AppShell>
      <PageHeader
        eyebrow="SaaS Platform Admin"
        title="Tenants & Subscriptions"
        subtitle="Manage every school on SchoolOS, control subscription status, and provision new school workspaces."
        actions={
          <button onClick={() => setOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
            <Plus className="w-4 h-4" /> Provision school
          </button>
        }
      />

      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        <KpiCard dark label="Total Schools" value={data?.schools.length ?? 0} icon={<Building2 className="w-4 h-4" />} hint="Isolated MySQL tenants" />
        <KpiCard label="Active Students" value={totalStudents} hint="Across all registered schools" />
        <KpiCard label="Subscription Plans" value={data?.plans.length ?? 0} hint="Starter / Growth / Pro / Enterprise" />
      </div>

      <div className="card-light overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[14px]">
            <thead>
              <tr className="bg-canvas-lavender/60 border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                <th className="py-3 px-4">School</th><th className="py-3 px-4">Students</th><th className="py-3 px-4">Plan</th><th className="py-3 px-4">Renewal</th><th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-soft">
              {data?.schools.map((sc) => (
                <tr key={sc.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink">{sc.name}</div>
                    <div className="text-[12px] text-ink-muted60">{sc.board} · {sc.city || sc.state}</div>
                  </td>
                  <td className="py-3 px-4 tabular-nums">{sc.active_students}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-ink">{sc.plan_name || "—"}</div>
                    <div className="text-[12px] text-ink-muted60 tabular-nums">{sc.monthly_price_paise ? `${formatINR(sc.monthly_price_paise)}/mo` : ""}</div>
                  </td>
                  <td className="py-3 px-4 tabular-nums text-[13px]">{formatDate(sc.renewal_date)}</td>
                  <td className="py-3 px-4"><StatusPill status={sc.status} /></td>
                  <td className="py-3 px-4 text-right">
                    <input
                      aria-label={`Status for ${sc.name}`}
                      list="admin-status-options"
                      defaultValue={sc.status}
                      key={`${sc.id}-${sc.status}`}
                      placeholder="active / trial"
                      onBlur={(e) => {
                        const val = e.target.value.trim().toLowerCase();
                        if (val !== sc.status && ["trial", "active", "past_due", "suspended", "cancelled"].includes(val)) {
                          void setStatus(sc.id, val);
                        } else {
                          e.target.value = sc.status;
                        }
                      }}
                      className="input-light w-32 text-[12.5px] py-1.5"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="admin-status-options">
            <option value="trial" />
            <option value="active" />
            <option value="past_due" />
            <option value="suspended" />
            <option value="cancelled" />
          </datalist>
        </div>
      </div>

      <Modal open={open} title="Provision New School" onClose={() => setOpen(false)}>
        <form onSubmit={createSchool} className="space-y-3.5">
          <input required className="input-light" placeholder="School name *" value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input className="input-light" placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <div>
              <input
                aria-label="Plan"
                list="admin-plan-options"
                className="input-light"
                placeholder="Plan (starter, growth, pro)"
                value={form.planCode}
                onChange={(e) => setForm({ ...form, planCode: e.target.value })}
              />
              <datalist id="admin-plan-options">
                <option value="starter" />
                <option value="growth" />
                <option value="pro" />
                <option value="enterprise" />
              </datalist>
            </div>
          </div>
          <input required className="input-light" placeholder="Owner full name *" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input required type="email" className="input-light" placeholder="Owner email *" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
            <input required type="password" minLength={8} className="input-light" placeholder="Password (8+ chars) *" value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Create school</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
