"use client";

import React from "react";
import { ArrowLeft, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { SchoolIllustration, SchoolScene } from "./SchoolIllustration";

const moduleScenes: Record<string, SchoolScene> = {
  students: "students", attendance: "attendance", fees: "fees", academics: "learning",
  timetable: "timetable", exams: "exams", homework: "library", notices: "notices",
  staff: "staff", reports: "reports", settings: "settings", portal: "portal", admin: "admin",
};

function useModuleScene(): SchoolScene {
  const pathname = usePathname();
  return moduleScenes[pathname.split("/")[1]] || "campus";
}

export function BackButton({
  fallback = "/dashboard",
  label = "Back",
  onClick,
  className = "",
}: {
  fallback?: string;
  label?: string;
  onClick?: () => void;
  className?: string;
}) {
  const router = useRouter();
  function handleClick() {
    if (onClick) return onClick();
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallback);
    }
  }
  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border-2 border-ink bg-white hover:bg-canvas-lavender text-ink text-[13.5px] font-semibold transition shrink-0 no-print ${className}`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  backHref = "/dashboard",
  backLabel = "Back",
  showBack = true,
  onBack,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  showBack?: boolean;
  onBack?: () => void;
}) {
  const scene = useModuleScene();
  return (
    <div className="page-intro">
      <div className="page-intro-copy">
        {showBack && (
          <div className="mb-3 no-print">
            <BackButton fallback={backHref} label={backLabel} onClick={onBack} />
          </div>
        )}
        {eyebrow && (
          <p className="eyebrow text-primary mb-1.5">{eyebrow}</p>
        )}
        <h1 className="heading-display text-[28px] sm:text-[34px] font-bold">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[15px] text-ink-muted60 mt-1.5 max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>
      <div className="page-intro-art" aria-hidden="true"><SchoolIllustration scene={scene} /></div>
      {actions && <div className="page-intro-actions flex flex-wrap items-center gap-2.5 no-print">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  icon,
  dark = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  dark?: boolean;
}) {
  if (dark) {
    return (
      <div
        className="dark-card p-5"
      >
        <div className="flex items-center justify-between text-primary-lav mb-3">
          <span className="eyebrow text-[11px]">{label}</span>
          {icon}
        </div>
        <div className="text-[30px] font-bold tracking-[-0.04em] text-studio-white tabular-nums leading-none">
          {value}
        </div>
        {hint && <p className="text-[13px] text-studio-dim mt-2">{hint}</p>}
      </div>
    );
  }
  return (
    <div className="card-light p-5 transition hover:border-primary/40">
      <div className="flex items-center justify-between text-ink-muted60 mb-3">
        <span className="eyebrow text-[11px] text-ink-muted48">{label}</span>
        {icon && <span className="text-primary">{icon}</span>}
      </div>
      <div className="text-[28px] font-bold tracking-[-0.04em] text-ink tabular-nums leading-none">
        {value}
      </div>
      {hint && <p className="text-[13px] text-ink-muted60 mt-2">{hint}</p>}
    </div>
  );
}

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const s = status.toLowerCase();
  let cls = "bg-canvas-chip text-ink";
  if (["active", "paid", "present", "published", "completed"].includes(s)) {
    cls = "bg-emerald-50 text-emerald-800 border border-emerald-200";
  } else if (["partial", "late", "trial", "approved", "draft"].includes(s)) {
    cls = "bg-canvas-chip text-primary-deep border border-primary/20";
  } else if (["unpaid", "absent", "past_due", "suspended", "reversed", "cancelled"].includes(s)) {
    cls = "bg-rose-50 text-rose-800 border border-rose-200";
  } else if (["excused", "transferred", "archived", "waived"].includes(s)) {
    cls = "bg-canvas-tint text-ink-muted80 border border-hairline-light";
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-semibold capitalize ${cls}`}>
      {label || s.replace(/_/g, " ")}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const scene = useModuleScene();
  return (
    <div className="card-light p-10 text-center bg-canvas-lavender/40">
      <div className="empty-art" aria-hidden="true"><SchoolIllustration scene={scene} /></div>
      <p className="text-[17px] font-semibold text-ink">{title}</p>
      <p className="text-[14px] text-ink-muted60 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = "max-w-xl",
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const scene = useModuleScene();
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef(onClose);
  const titleId = React.useId();
  closeRef.current = onClose;
  React.useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = dialogRef.current;
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    ) || []).filter(el => el.getClientRects().length > 0);
    const firstInput = dialog?.querySelector<HTMLElement>("input:not([disabled]), select:not([disabled]), textarea:not([disabled])");
    const touchLayout = window.matchMedia("(pointer: coarse), (max-width: 640px)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    (touchLayout ? dialog : firstInput || focusable()[0] || dialog)?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); closeRef.current(); }
      if (e.key !== "Tab") return;
      const elements = focusable();
      const first = elements[0], last = elements[elements.length - 1];
      if (!first) { e.preventDefault(); dialog?.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`modal-surface w-full ${maxWidth} max-h-[90vh] overflow-y-auto p-6 sm:p-8`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="min-w-0">
            <div className="mb-3">
              <BackButton label="Back" onClick={onClose} />
            </div>
            <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.03em] text-ink">{title}</h2>
            {subtitle && <p className="text-[14px] text-ink-muted60 mt-0.5">{subtitle}</p>}
          </div>
          <div className="modal-heading-actions">
            <div className="modal-art" aria-hidden="true"><SchoolIllustration scene={scene} /></div>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-canvas-lavender text-ink-muted60"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
