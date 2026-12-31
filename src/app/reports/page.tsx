"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppContext";
import { PageHeader } from "@/components/UI";
import { todayISO } from "@/lib/format";

interface ReportPayload {
  title: string;
  headers: string[];
  rows: (string | number | null)[][];
}

export default function ReportsPage() {
  const { can } = useApp();
  const [type, setType] = useState("students");
  const [date, setDate] = useState(todayISO());
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    fetch(`/api/v1/reports?type=${type}&date=${date}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not load report");
        setReport(j);
      })
      .catch((e) => setError(e.message));
  }, [type, date]);

  const options = [
    ["students", "Student Roster"],
    ["attendance", "Attendance % Summary"],
    ...(can("fees.view") ? [["fees", "Outstanding Fees Ledger"], ["daily_closing", "Daily Counter Closing"]] : []),
  ];

  return (
    <AppShell>
      <PageHeader
        eyebrow="Analytics & Exports"
        title="School Reports"
        subtitle="Preview live MySQL reports and export Excel-ready CSV files with UTF-8 encoding."
        actions={
          <>
            {type === "daily_closing" && (
              <input type="date" className="input-light w-auto" value={date} onChange={(e) => setDate(e.target.value)} />
            )}
            <a href={`/api/v1/reports?type=${type}&date=${date}&format=csv`} className="button-primary inline-flex items-center gap-2 text-[14px]">
              <Download className="w-4 h-4" /> Download CSV
            </a>
          </>
        }
      />

      <div className="flex flex-wrap gap-2 mb-5">
        {options.map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => setType(k)}
            className={`px-4 py-2 rounded-full text-[13.5px] font-semibold ${type === k ? "bg-primary text-white" : "bg-white border border-hairline-light text-ink-muted80"}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {error ? (
        <div className="card-light p-6 text-rose-700 bg-rose-50 border-rose-200">{error}</div>
      ) : (
        <div className="card-light overflow-hidden">
          <div className="px-5 py-3.5 bg-canvas-lavender/60 border-b border-hairline-light font-bold text-ink">
            {report?.title || "Loading…"}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-hairline-light text-[12px] uppercase text-ink-muted60">
                  {report?.headers.map((h) => <th key={h} className="py-2.5 px-4 whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {report?.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, ci) => <td key={ci} className="py-2.5 px-4 tabular-nums whitespace-nowrap text-ink">{cell ?? "—"}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppShell>
  );
}
