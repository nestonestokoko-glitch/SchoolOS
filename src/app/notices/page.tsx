"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { Modal, PageHeader } from "@/components/UI";
import { formatDate } from "@/lib/format";

interface NoticesData {
  notices: { id: string; title: string; body: string; audience: string; published_at: string; author_name: string | null }[];
  notifications: { id: string; title: string; message: string; kind: string; is_read: number; created_at: string }[];
  classes: { id: string; name: string }[];
}

export default function NoticesPage() {
  const { can, toast, refreshMe } = useApp();
  const [data, setData] = useState<NoticesData | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", body: "", audience: "all", targetClassId: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/v1/notices", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/v1/notices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return toast(j.error || "Could not publish notice", "error");
    toast("Notice published & in-app alerts sent!");
    setOpen(false);
    setForm({ title: "", body: "", audience: "all", targetClassId: "" });
    void load();
    void refreshMe();
  }

  async function markAllRead() {
    await fetch("/api/v1/notices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_read" }),
    });
    toast("Notifications marked read");
    void load();
    void refreshMe();
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Communication"
        title="Notices & Notifications"
        subtitle="Centralized announcements delivered directly inside SchoolOS (zero per-message cost)."
        actions={
          can("notices.publish") ? (
            <button onClick={() => setOpen(true)} className="button-primary inline-flex items-center gap-2 text-[14px]">
              <Plus className="w-4 h-4" /> Publish notice
            </button>
          ) : undefined
        }
      />

      <div className="grid lg:grid-cols-[1.35fr_1fr] gap-6">
        <div className="space-y-4">
          {data?.notices.map((n) => (
            <article key={n.id} className="card-light p-6">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-canvas-chip text-primary-deep text-[11.5px] font-bold uppercase tracking-wide">
                  {n.audience}
                </span>
                <span className="text-[12.5px] text-ink-muted48 tabular-nums">{formatDate(n.published_at)}</span>
              </div>
              <h3 className="text-[19px] font-bold text-ink">{n.title}</h3>
              <p className="text-[14.5px] text-ink-muted60 mt-2 leading-relaxed whitespace-pre-wrap">{n.body}</p>
              <p className="text-[12px] text-ink-muted48 mt-4">By {n.author_name || "School Office"}</p>
            </article>
          ))}
        </div>

        <div className="card-light p-6 h-fit">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[17px] font-bold text-ink inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary" /> Your Inbox
            </h2>
            <button onClick={() => void markAllRead()} className="text-[12.5px] font-semibold text-primary hover:underline inline-flex items-center gap-1">
              <CheckCheck className="w-3.5 h-3.5" /> Mark read
            </button>
          </div>
          {!data || data.notifications.length === 0 ? (
            <p className="text-[14px] text-ink-muted60">All caught up.</p>
          ) : (
            <div className="space-y-2.5">
              {data.notifications.map((nf) => (
                <div key={nf.id} className={`p-3.5 rounded-[12px] border ${nf.is_read ? "bg-white border-hairline-soft" : "bg-canvas-lavender border-primary/25"}`}>
                  <p className="font-semibold text-[14px] text-ink">{nf.title}</p>
                  <p className="text-[12.5px] text-ink-muted60 mt-0.5">{nf.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={open} title="Publish Announcement" onClose={() => setOpen(false)}>
        <form onSubmit={publish} className="space-y-4">
          <input required className="input-light" placeholder="Notice title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select aria-label="Notice audience" className="input-light" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="all">Everyone (All roles)</option>
            <option value="parents">Parents only</option>
            <option value="teachers">Teachers only</option>
            <option value="students">Students only</option>
            <option value="class">Specific class</option>
          </select>
          {form.audience === "class" && (
            <select aria-label="Target class" required className="input-light" value={form.targetClassId} onChange={(e) => setForm({ ...form, targetClassId: e.target.value })}>
              <option value="">Choose class…</option>
              {data?.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <textarea required rows={5} className="input-light" placeholder="Write the full announcement clearly…" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="button-secondary">Cancel</button>
            <button type="submit" className="button-primary">Publish notice</button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
