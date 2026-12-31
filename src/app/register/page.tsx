"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, AlertCircle } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { AuthFrame } from "@/components/AuthFrame";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshMe, toast } = useApp();
  const [form, setForm] = useState({ schoolName: "", board: "CBSE", city: "", state: "Bihar", ownerName: "", email: "", phone: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || "Could not create school."); return; }
      await refreshMe(); toast("School workspace created"); router.push("/dashboard");
    } catch { setError("Network error while creating school."); }
    finally { setLoading(false); }
  }
  const fields: { key: keyof typeof form; label: string; placeholder: string; type?: string; required?: boolean }[] = [
    { key: "schoolName", label: "School name", placeholder: "e.g. Patna Public Academy", required: true },
    { key: "city", label: "City", placeholder: "e.g. Patna" },
    { key: "state", label: "State", placeholder: "e.g. Bihar" },
    { key: "ownerName", label: "Owner or principal name", placeholder: "Full name", required: true },
    { key: "phone", label: "Phone", placeholder: "Mobile number", type: "tel" },
    { key: "email", label: "Admin email", placeholder: "you@school.edu", type: "email", required: true },
    { key: "password", label: "Password", placeholder: "At least 8 characters", type: "password", required: true },
  ];
  function field(f: typeof fields[number]) {
    return <label key={f.key} className={f.key === "schoolName" || f.key === "password" ? "auth-full" : ""}>
      {f.label}<input className="input-light" type={f.type || "text"} required={f.required}
        minLength={f.key === "password" ? 8 : undefined} placeholder={f.placeholder}
        value={form[f.key]} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />
    </label>;
  }
  return <AuthFrame mode="register">
    <div className="auth-heading"><p className="section-kicker">School onboarding</p><h2>Register your school</h2><p>Create a workspace for your school and its team.</p></div>
    {error && <div className="auth-warning" role="alert"><AlertCircle size={18} />{error}</div>}
    <form onSubmit={onSubmit} className="auth-form">
      <div className="auth-fields">
        {field(fields[0])}
        <div className="auth-field"><label htmlFor="register-board">Board</label>
          <input
            id="register-board"
            list="register-board-options"
            maxLength={40}
            className="input-light"
            placeholder="e.g. CBSE, BSEB, ICSE, State Board"
            value={form.board}
            onChange={e => setForm({ ...form, board: e.target.value })}
          />
          <datalist id="register-board-options">
            <option value="CBSE" />
            <option value="BSEB" />
            <option value="ICSE" />
            <option value="State Board" />
          </datalist>
        </div>
        {fields.slice(1, -1).map(field)}
        {field(fields[fields.length - 1])}
      </div>
      <button className="auth-submit" disabled={loading} type="submit">{loading ? "Creating workspace…" : "Create school workspace"}<ArrowRight size={18} /></button>
    </form>
    <p className="auth-alternate">Already registered? <Link href="/login">Sign in</Link></p>
  </AuthFrame>;
}
