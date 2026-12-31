"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, AlertCircle } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AuthFrame } from "@/components/AuthFrame";

const DEMO_ACCOUNTS = [
  { role: "Owner", email: "owner@svm.demo", pass: "Demo@12345" },
  { role: "Accountant", email: "accountant@svm.demo", pass: "Demo@12345" },
  { role: "Teacher", email: "teacher@svm.demo", pass: "Demo@12345" },
  { role: "Parent", email: "parent@svm.demo", pass: "Demo@12345" },
  { role: "Student", email: "student@svm.demo", pass: "Demo@12345" },
  { role: "Super Admin", email: "admin@schoolos.local", pass: "Admin@12345" },
];
const showDemo = process.env.NODE_ENV !== "production";

export default function LoginPage() {
  const router = useRouter();
  const { refreshMe, dbConnected, dbError, toast } = useApp();
  const [email, setEmail] = useState(showDemo ? "owner@svm.demo" : "");
  const [password, setPassword] = useState(showDemo ? "Demo@12345" : "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setSubmitting(true); setError("");
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || "Sign in failed."); return; }
      const user = await refreshMe(); toast("Signed in to SchoolOS");
      const portalOnly = user && (user.permissions.includes("parent.portal") || user.permissions.includes("student.portal"));
      router.push(portalOnly ? "/portal" : user?.isSuperAdmin && !user.schoolId ? "/admin" : "/dashboard");
    } catch { setError("Network error while signing in."); }
    finally { setSubmitting(false); }
  }
  const warning = error || (dbConnected === false ? `Database unavailable. ${dbError || "Please contact your administrator."}` : "");
  return <AuthFrame>
    <div className="auth-heading"><p className="section-kicker">Workspace access</p><h2>Welcome back</h2><p>Sign in to your SchoolOS account.</p></div>
    {warning && <div className="auth-warning" role="alert"><AlertCircle size={18} />{warning}</div>}
    <form onSubmit={onSubmit} className="auth-form">
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@school.edu" className="input-light" /></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" className="input-light" /></label>
      <button className="auth-submit" disabled={submitting} type="submit">{submitting ? "Signing in…" : "Sign in"}<ArrowRight size={18} /></button>
    </form>
    <p className="auth-alternate">New to SchoolOS? <Link href="/register">Register your school</Link></p>
    {showDemo && <details className="demo-roles">
      <summary>Try a demo account</summary>
      <div>{DEMO_ACCOUNTS.map(a => <button type="button" key={a.email} onClick={() => { setEmail(a.email); setPassword(a.pass); setError(""); }}>{a.role}</button>)}</div>
    </details>}
  </AuthFrame>;
}
