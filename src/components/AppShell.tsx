"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Users, GraduationCap, CalendarCheck, ReceiptIndianRupee,
  FileSpreadsheet, Clock, BookOpen, Megaphone, UserCheck, BarChart3, Settings,
  ShieldCheck, Home, LogOut, Menu, X, Search, Building2, Bell, ChevronRight,
  ChevronsUpDown, ArrowLeft,
} from "lucide-react";
import { useApp } from "./AppContext";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  group: string;
  perm?: string;
  moduleKey?: string;
  superOnly?: boolean;
  portalOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Workspace" },
  { href: "/portal", label: "Family Portal", icon: Home, group: "Workspace", portalOnly: true },
  { href: "/students", label: "Students", icon: Users, group: "School life", perm: "students.view", moduleKey: "students" },
  { href: "/academics", label: "Academics", icon: GraduationCap, group: "School life", perm: "academics.view", moduleKey: "academics" },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck, group: "School life", perm: "attendance.view", moduleKey: "attendance" },
  { href: "/timetable", label: "Timetable", icon: Clock, group: "School life", perm: "timetable.view", moduleKey: "timetable" },
  { href: "/exams", label: "Exams & Cards", icon: FileSpreadsheet, group: "School life", perm: "exams.view", moduleKey: "exams" },
  { href: "/homework", label: "Homework", icon: BookOpen, group: "School life", perm: "homework.view", moduleKey: "homework" },
  { href: "/fees", label: "Fees & Receipts", icon: ReceiptIndianRupee, group: "Administration", perm: "fees.view", moduleKey: "fees" },
  { href: "/staff", label: "Staff", icon: UserCheck, group: "Administration", perm: "staff.view", moduleKey: "staff" },
  { href: "/notices", label: "Notices", icon: Megaphone, group: "Administration", perm: "notices.view", moduleKey: "notices" },
  { href: "/reports", label: "Reports & CSV", icon: BarChart3, group: "Administration", perm: "reports.export", moduleKey: "reports" },
  { href: "/settings", label: "Settings & SQL", icon: Settings, group: "Manage", perm: "settings.manage" },
  { href: "/admin", label: "SaaS Admin", icon: ShieldCheck, group: "Manage", superOnly: true },
];

export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span className={"brand-mark " + className} aria-hidden="true">
      {/* The supplied school artwork is also used as the Android launcher icon. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/schoolos-logo.png" alt="" width={40} height={40} />
    </span>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(n => n[0]).join("").toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, schools, loading, unreadNotifications, switchSchool, logout, can } = useApp();
  const [drawer, setDrawer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const editing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName || "");
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !editing)) {
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        e.preventDefault(); setSearch(""); setSearchOpen(true);
      }
      if (e.key === "Escape") { setSearchOpen(false); setDrawer(false); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (searchOpen) searchRef.current?.focus(); }, [searchOpen]);

  if (loading || !user) return <div className="workspace-loading"><span className="loading-spinner" /> Loading workspace</div>;
  const items = NAV.filter(item => {
    if (item.superOnly) return user.isSuperAdmin;
    if (item.portalOnly) return can("parent.portal") || can("student.portal");
    if (item.moduleKey && user.enabledModules.length && !user.enabledModules.includes(item.moduleKey)) return false;
    return !item.perm || can(item.perm);
  });
  const current = items.find(i => pathname === i.href || pathname.startsWith(i.href + "/"));
  const role = user.roles.map(r => r.name).join(", ") || (user.isSuperAdmin ? "Super Admin" : "Member");
  const sidebar = (
    <div className="sidebar-inner">
      <Link href="/dashboard" className="sidebar-brand" onClick={() => setDrawer(false)}>
        <BrandMark />
        <span><strong>SchoolOS</strong><small>School management</small></span>
      </Link>
      <div className="school-switch">
        <span className="school-switch-icon"><Building2 size={18} /></span>
        <span className="school-switch-copy"><small>Current workspace</small><strong>{user.schoolName || "Platform Console"}</strong></span>
        {schools.length > 1 && <ChevronsUpDown size={15} className="school-chevron" />}
        {schools.length > 1 && <select aria-label="Switch school" value={user.schoolId || ""} onChange={e => void switchSchool(e.target.value)}>
          {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>}
      </div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {["Workspace", "School life", "Administration", "Manage"].map(group => {
          const groupItems = items.filter(i => i.group === group);
          if (!groupItems.length) return null;
          return <div className="nav-group" key={group}>
            <p>{group}</p>
            {groupItems.map(({ href, label, icon: Icon }) => {
              const active = current?.href === href;
              return <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={"nav-link" + (active ? " nav-link-active" : "")}
                onClick={() => setDrawer(false)}>
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span>{label}</span>
                {href === "/notices" && unreadNotifications > 0 && <b className="nav-count">{unreadNotifications}</b>}
              </Link>;
            })}
          </div>;
        })}
      </nav>
      <div className="sidebar-account">
        <span className="account-avatar">{initials(user.fullName)}</span>
        <span className="account-copy"><strong>{user.fullName}</strong><small>{role}</small></span>
        <button onClick={() => void logout()} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
      </div>
    </div>
  );

  return <div className="workspace-layout">
    <aside className="workspace-sidebar no-print">{sidebar}</aside>
    {drawer && <div className="drawer-backdrop no-print" onClick={() => setDrawer(false)}>
      <aside className="drawer-panel" onClick={e => e.stopPropagation()}>
        <button className="drawer-close" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={19} /></button>
        {sidebar}
      </aside>
    </div>}
    <div className="workspace-main">
      <header className="workspace-topbar no-print">
        <button className="mobile-menu" onClick={() => setDrawer(true)} aria-label="Open navigation"><Menu size={21} /></button>
        {pathname !== "/dashboard" && (
          <button
            type="button"
            className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border-2 border-ink bg-white hover:bg-canvas-lavender text-ink text-[13px] font-semibold shrink-0"
            aria-label="Go back"
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) router.back();
              else router.push("/dashboard");
            }}
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Back</span>
          </button>
        )}
        <div className="breadcrumb min-w-0"><span>Workspace</span><ChevronRight size={15} /><strong className="truncate">{current?.label || "SchoolOS"}</strong></div>
        <div className="topbar-actions">
          <button className="search-trigger" onClick={() => { setSearch(""); setSearchOpen(true); }}>
            <Search size={17} /><span>Search modules</span><kbd>Ctrl K</kbd>
          </button>
          <Link className="notification-button" href="/notices" aria-label="Open notices">
            <Bell size={19} />{unreadNotifications > 0 && <i />}
          </Link>
        </div>
      </header>
      <main className="workspace-content">{children}</main>
    </div>
    {searchOpen && <div className="search-backdrop no-print" onClick={() => setSearchOpen(false)}>
      <div className="search-dialog" role="dialog" aria-modal="true" aria-label="Search modules" onClick={e => e.stopPropagation()}>
        <div className="search-dialog-input"><Search size={20} /><input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search school modules…" /><button type="button" onClick={() => setSearchOpen(false)}>Back</button></div>
        <div className="search-results">
          <p>School modules</p>
          {items.filter(i => i.label.toLowerCase().includes(search.toLowerCase())).map(({ href, label, icon: Icon }) =>
            <Link key={href} href={href} onClick={() => setSearchOpen(false)}><Icon size={18} />{label}<ChevronRight size={15} /></Link>)}
          {!items.some(i => i.label.toLowerCase().includes(search.toLowerCase())) && <span>No matching modules.</span>}
        </div>
      </div>
    </div>}
  </div>;
}
