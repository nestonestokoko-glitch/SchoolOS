"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { SchoolIllustration, SchoolScene } from "@/components/SchoolIllustration";
import {
  Users, CalendarCheck, ReceiptIndianRupee, UserPlus,
  Megaphone, ArrowUpRight, AlertCircle, Wallet, BookOpen, ChevronRight,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { StatusPill } from "@/components/UI";
import { formatDate, formatINR } from "@/lib/format";

interface DashboardData {
  today: string;
  stats: {
    activeStudents: number | null;
    activeStaff: number;
    totalClasses: number;
    attendanceToday: { total: number; present: number; absent: number; late: number };
  };
  fees: {
    todayCollectionPaise: number;
    monthCollectionPaise: number;
    outstandingPaise: number;
    recentPayments: {
      id: string; receipt_no: string; amount_paise: number; paid_on: string;
      status: string; student_name: string;
    }[];
  } | null;
  recentStudents: {
    id: string; admission_no: string; full_name: string; admission_date: string;
    class_name: string | null; section_name: string | null;
  }[];
  recentNotices: { id: string; title: string; audience: string; published_at: string; body: string }[];
  classBreakdown: { class_name: string; student_count: number }[];
}

function Metric({ icon, label, value, detail, scene }: {
  icon: React.ReactNode; label: string; value: string | number; detail: string; scene?: SchoolScene;
}) {
  const scenes: Record<string, SchoolScene> = {
    "Active students": "students", "Today's attendance": "attendance", "Monthly collection": "fees",
    "Pending dues": "fees", "Active staff": "staff", Classes: "learning",
  };
  return <div className="metric-card">
    <div className="metric-art" aria-hidden="true"><SchoolIllustration scene={scene || scenes[label] || "campus"} /></div>
    <div className="metric-top"><span className="metric-icon">{icon}</span><span>{label}</span></div>
    <div className="metric-value">{value}</div>
    <p>{detail}</p>
  </div>;
}

function PanelHeading({ label, title, href, link }: { label: string; title: string; href?: string; link?: string }) {
  const scenes: Record<string, SchoolScene> = { Enrolment: "students", "Daily roll call": "attendance", Finance: "fees", Communications: "notices", Admissions: "enrolment" };
  return <div className="panel-heading">
    <div><p className="section-kicker">{label}</p><h2>{title}</h2></div>
    <div className="panel-spot" aria-hidden="true"><SchoolIllustration scene={scenes[label] || "campus"} /></div>
    {href && <Link href={href} className="panel-link">{link}<ArrowUpRight size={15} /></Link>}
  </div>;
}

export default function DashboardPage() {
  const { user, can } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError("");
    fetch("/api/v1/dashboard", { cache: "no-store", signal: controller.signal })
      .then(async r => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not load dashboard");
        setData(j);
      }).catch(e => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [user?.schoolId]);
  const att = data?.stats.attendanceToday;
  const percent = att?.total ? Math.round((att.present + att.late) / att.total * 100) : null;
  const maxCount = Math.max(1, ...(data?.classBreakdown.map(c => Number(c.student_count)) || []));
  const presentShare = att?.total ? att.present / att.total * 100 : 0;
  const lateShare = att?.total ? att.late / att.total * 100 : 0;
  const firstName = user?.fullName.split(" ")[0] || "there";

  return <AppShell>
    <section className="dashboard-hero">
      <div className="hero-copy">
        <div className="hero-eyebrow"><span /> School overview</div>
        <h1>Good day, <em>{firstName}</em></h1>
        <p>Your daily view of {user?.schoolName || "your school"}.</p>
        <div className="hero-actions">
          {can("students.create") && <Link className="hero-primary" href="/students?create=1"><UserPlus size={17} /> Add student</Link>}
          {can("attendance.take") && <Link className="hero-secondary" href="/attendance"><CalendarCheck size={17} /> Take attendance</Link>}
          {(can("parent.portal") || can("student.portal")) && <Link className="hero-primary" href="/portal">Open portal <ChevronRight size={17} /></Link>}
        </div>
      </div>
      <SchoolIllustration className="school-illustration" />
      {data?.today && <div className="hero-date">{formatDate(data.today)}</div>}
    </section>
    {error && <div className="dashboard-error"><AlertCircle size={18} />{error}</div>}
    <div className="overview-heading"><div><p className="section-kicker">At a glance</p><h2>School metrics</h2></div><span className="live-label"><i /> Live overview</span></div>
    <div className="metrics-grid">
      {data?.stats.activeStudents !== null && <Metric icon={<Users size={20} />} label="Active students" value={data?.stats.activeStudents ?? "—"} detail={data ? `${data.stats.totalClasses} classes · ${data.stats.activeStaff} staff` : "Loading enrolment"} />}
      <Metric icon={<CalendarCheck size={20} />} label="Today's attendance" value={percent !== null ? `${percent}%` : data ? "—" : "…"} detail={att?.total ? `${att.present} present · ${att.absent} absent` : "No roll call recorded"} />
      {data?.fees ? <>
        <Metric icon={<ReceiptIndianRupee size={20} />} label="Monthly collection" value={formatINR(data.fees.monthCollectionPaise)} detail={`Today: ${formatINR(data.fees.todayCollectionPaise)}`} />
        <Metric icon={<Wallet size={20} />} label="Pending dues" value={formatINR(data.fees.outstandingPaise)} detail="Outstanding fee balance" />
      </> : <>
        <Metric icon={<Users size={20} />} label="Active staff" value={data?.stats.activeStaff ?? "—"} detail="Teaching and admin team" />
        <Metric icon={<BookOpen size={20} />} label="Classes" value={data?.stats.totalClasses ?? "—"} detail="Configured classes" />
      </>}
    </div>
    <div className="dashboard-panels">
      <section className="dashboard-panel">
        <PanelHeading label="Enrolment" title="Students by class" href={can("students.view") ? "/students" : undefined} link="Students" />
        {data?.classBreakdown.length ? <div className="class-chart">
          {data.classBreakdown.map(c => {
            const count = Number(c.student_count);
            return <div className="class-chart-row" key={c.class_name}>
              <span>{c.class_name}</span><div className="chart-track"><div style={{ width: `${count / maxCount * 100}%` }} /></div><strong>{count}</strong>
            </div>;
          })}
        </div> : <p className="panel-empty">No class enrolment data available.</p>}
      </section>
      <section className="dashboard-panel">
        <PanelHeading label="Daily roll call" title="Attendance today" href={can("attendance.view") ? "/attendance" : undefined} link="View" />
        <div className="attendance-summary">
          <div className="attendance-ring">
            <svg viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--stone)" strokeWidth="4" />
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--forest)" strokeWidth="4" pathLength="100" strokeDasharray={`${presentShare} ${100 - presentShare}`} transform="rotate(-90 20 20)" />
              <circle cx="20" cy="20" r="16" fill="none" stroke="var(--ember)" strokeWidth="4" pathLength="100" strokeDasharray={`${lateShare} ${100 - lateShare}`} strokeDashoffset={-presentShare} transform="rotate(-90 20 20)" />
            </svg>
            <div><strong>{percent !== null ? `${percent}%` : "—"}</strong><small>Attended</small></div>
          </div>
          <div className="attendance-legend">
            {[["Present", att?.present ?? 0, "present"], ["Late", att?.late ?? 0, "late"], ["Absent", att?.absent ?? 0, "absent"]].map(([name, count, kind]) =>
              <div key={name}><i className={`legend-dot ${kind}`} /><span>{name}</span><strong>{count}</strong></div>)}
          </div>
        </div>
      </section>
      {data?.fees && <section className="dashboard-panel">
        <PanelHeading label="Finance" title="Recent receipts" href="/fees" link="Open fees" />
        {data.fees.recentPayments.length ? <div className="panel-list">
          {data.fees.recentPayments.map(p => <div className="panel-list-row" key={p.id}>
            <div><strong>{p.student_name}</strong><small>{p.receipt_no} · {formatDate(p.paid_on)}</small></div>
            <div className="row-end"><strong>{formatINR(p.amount_paise)}</strong><StatusPill status={p.status} /></div>
          </div>)}
        </div> : <p className="panel-empty">No receipts recorded yet.</p>}
      </section>}
      <section className="dashboard-panel">
        <PanelHeading label="Communications" title="Latest notices" href={can("notices.view") ? "/notices" : undefined} link="View all" />
        {data?.recentNotices.length ? <div className="notice-list">
          {data.recentNotices.map(n => <article key={n.id}><span className="notice-icon"><Megaphone size={17} /></span><div><strong>{n.title}</strong><p>{n.body}</p></div></article>)}
        </div> : <p className="panel-empty">No notices published yet.</p>}
      </section>
      {!!data?.recentStudents.length && <section className="dashboard-panel">
        <PanelHeading label="Admissions" title="Recent students" href={can("students.view") ? "/students" : undefined} link="Manage" />
        <div className="panel-list">{data.recentStudents.map(s => <Link className="panel-list-row" key={s.id} href={`/students/${s.id}`}>
          <div><strong>{s.full_name}</strong><small>{s.admission_no} · {s.class_name || "—"} {s.section_name || ""}</small></div>
          <ChevronRight size={16} />
        </Link>)}</div>
      </section>}
    </div>
  </AppShell>;
}
