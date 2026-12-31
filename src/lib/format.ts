import crypto from "crypto";

export function newId(): string {
  return crypto.randomUUID();
}

export function formatINR(paise: number | string | null | undefined): string {
  const num = Number(paise ?? 0) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function rupeesToPaise(rupees: number | string): number {
  const n = typeof rupees === "string" ? Number(rupees.replace(/,/g, "").trim()) : rupees;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00` : value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function csvEscape(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvEscape).join(",")];
  for (const r of rows) {
    lines.push(r.map(csvEscape).join(","));
  }
  // UTF-8 BOM so Microsoft Excel opens Hindi & rupee symbols cleanly
  return "\uFEFF" + lines.join("\r\n");
}

export function parseGrade(percentage: number, bands?: { grade: string; min: number; label: string }[]): string {
  const list =
    bands && bands.length > 0
      ? bands
      : [
          { grade: "A+", min: 90, label: "Outstanding" },
          { grade: "A", min: 80, label: "Excellent" },
          { grade: "B+", min: 70, label: "Very Good" },
          { grade: "B", min: 60, label: "Good" },
          { grade: "C", min: 50, label: "Average" },
          { grade: "D", min: 33, label: "Pass" },
          { grade: "F", min: 0, label: "Needs Improvement" },
        ];
  for (const b of [...list].sort((a, b) => b.min - a.min)) {
    if (percentage >= b.min) return b.grade;
  }
  return "F";
}

export function dayName(dayOfWeek: number): string {
  return ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][dayOfWeek] || "";
}
