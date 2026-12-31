"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Database, Save } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { PageHeader } from "@/components/UI";
import { ALL_MODULE_KEYS } from "@/lib/permissions";
import { formatDate } from "@/lib/format";

interface SettingsData {
  school: {
    name: string;
    board: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string;
    receipt_prefix: string;
    enabled_modules: string | string[];
  };
  roles: { id: string; code: string; name: string; description: string; perm_count: number }[];
  users: { id: string; full_name: string; email: string; roles: string | null; last_login_at: string | null }[];
  auditLogs: { action: string; summary: string; created_at: string; actor_name: string | null }[];
  mysqlTables: { tableName: string; approxRows: number }[];
}

export default function SettingsPage() {
  const { toast, refreshMe } = useApp();
  const [data, setData] = useState<SettingsData | null>(null);
  const [form, setForm] = useState({ name: "", board: "", phone: "", email: "", address: "", city: "", state: "Bihar", receiptPrefix: "RCP", enabledModules: [] as string[] });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/settings", { cache: "no-store" });
    if (res.ok) {
      const d: SettingsData = await res.json();
      setData(d);
      const mods = Array.isArray(d.school.enabled_modules)
        ? d.school.enabled_modules
        : JSON.parse(d.school.enabled_modules || "[]");
      setForm({
        name: d.school.name,
        board: d.school.board || "",
        phone: d.school.phone || "",
        email: d.school.email || "",
        address: d.school.address || "",
        city: d.school.city || "",
        state: d.school.state || "Bihar",
        receiptPrefix: d.school.receipt_prefix || "RCP",
        enabledModules: mods,
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) return toast("Could not save settings", "error");
    toast("Settings saved to MySQL!");
    await refreshMe();
    void load();
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="School Configuration"
        title="Settings, Roles & MySQL Inspector"
        subtitle="Update school details, toggle enabled modules, inspect user accounts, and view live MySQL table status."
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* School Form */}
        <form onSubmit={save} className="card-light p-6 space-y-4">
          <h2 className="text-[18px] font-bold text-ink">School Profile & Receipts</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><label className="text-[12.5px] font-semibold text-ink-muted80">School Name</label><input className="input-light mt-1" placeholder="e.g. Patna Public Academy" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div>
              <label className="text-[12.5px] font-semibold text-ink-muted80">Board</label>
              <input list="settings-board-options" className="input-light mt-1" placeholder="e.g. CBSE, BSEB, ICSE" value={form.board} onChange={(e) => setForm({ ...form, board: e.target.value })} />
              <datalist id="settings-board-options">
                <option value="CBSE" /><option value="BSEB" /><option value="ICSE" /><option value="State Board" />
              </datalist>
            </div>
            <div><label className="text-[12.5px] font-semibold text-ink-muted80">Receipt Prefix</label><input className="input-light mt-1 font-mono" placeholder="e.g. PPA" value={form.receiptPrefix} onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value })} /></div>
            <div><label className="text-[12.5px] font-semibold text-ink-muted80">Phone</label><input className="input-light mt-1" placeholder="e.g. 9876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="text-[12.5px] font-semibold text-ink-muted80">City</label><input className="input-light mt-1" placeholder="e.g. Patna" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="text-[12.5px] font-semibold text-ink-muted80">Address</label><input className="input-light mt-1" placeholder="Full school address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          </div>

          <div>
            <p className="text-[12.5px] font-semibold text-ink-muted80 mb-2">Enabled Modules (hidden in sidebar when off)</p>
            <div className="flex flex-wrap gap-2">
              {ALL_MODULE_KEYS.map((m) => {
                const on = form.enabledModules.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        enabledModules: on ? p.enabledModules.filter((x) => x !== m) : [...p.enabledModules, m],
                      }))
                    }
                    className={`px-3 py-1.5 rounded-full text-[12.5px] font-semibold capitalize border ${on ? "bg-primary text-white border-primary" : "bg-white border-hairline-light text-ink-muted60"}`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="submit" className="button-primary inline-flex items-center gap-2 text-[14px]">
            <Save className="w-4 h-4" /> Save settings
          </button>
        </form>

        {/* Live MySQL Tables Viewer */}
        <div className="card-light p-6">
          <div className="flex items-center gap-2 mb-3">
            <Database className="w-5 h-5 text-primary" />
            <h2 className="text-[18px] font-bold text-ink">MySQL Database Tables ({data?.mysqlTables.length ?? 0})</h2>
          </div>
          <p className="text-[13px] text-ink-muted60 mb-4">
            Open <code className="font-mono bg-canvas-chip px-1.5 py-0.5 rounded text-primary-deep">database/schema.sql</code> anytime to inspect or repair tables directly in MySQL Workbench or phpMyAdmin.
          </p>
          <div className="grid grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
            {data?.mysqlTables.map((t) => (
              <div key={t.tableName} className="px-3 py-2 rounded-[10px] bg-canvas-lavender flex justify-between items-center text-[12.5px]">
                <span className="font-mono text-ink truncate">{t.tableName}</span>
                <span className="tabular-nums text-primary-deep font-semibold ml-2">{t.approxRows ?? 0}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Users */}
        <div className="card-light p-6">
          <h2 className="text-[18px] font-bold text-ink mb-3">MySQL Login Accounts</h2>
          <div className="divide-y divide-hairline-soft">
            {data?.users.map((u) => (
              <div key={u.id} className="py-2.5 flex justify-between gap-2 text-[13.5px]">
                <div>
                  <p className="font-semibold text-ink">{u.full_name}</p>
                  <p className="text-[12px] text-ink-muted60 font-mono">{u.email}</p>
                </div>
                <span className="text-[12px] font-semibold text-primary-deep">{u.roles || "Member"}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Audit Logs */}
        <div className="card-light p-6">
          <h2 className="text-[18px] font-bold text-ink mb-3">Recent Audit Logs</h2>
          <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {data?.auditLogs.map((l, i) => (
              <div key={i} className="border-b border-hairline-soft pb-2 text-[13px]">
                <p className="text-ink font-medium">{l.summary}</p>
                <p className="text-[11.5px] text-ink-muted48">{l.actor_name || "System"} · {l.action} · {formatDate(l.created_at)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
