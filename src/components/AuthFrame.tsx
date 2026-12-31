import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "./AppShell";
import { SchoolIllustration } from "./SchoolIllustration";

export function AuthFrame({ children, mode = "login" }: { children: React.ReactNode; mode?: "login" | "register" }) {
  return <div className="auth-layout">
    <aside className="auth-story">
      <Link href="/" className="auth-brand"><BrandMark /><span>SchoolOS</span></Link>
      <div className="auth-story-content">
        <p className="hero-eyebrow"><span /> School management</p>
        <h1>{mode === "register" ? "Every school starts here." : "A clearer view of school life."}</h1>
        <p>{mode === "register" ? "Set up a workspace for your school and the people who make it run." : "Bring your people, learning and daily operations together in one workspace."}</p>
        <div className="auth-art" aria-hidden="true"><SchoolIllustration scene={mode === "register" ? "enrolment" : "library"} /></div>
      </div>
      <p className="auth-story-footer">SchoolOS workspace</p>
    </aside>
    <main className="auth-main">
      <Link href="/" className="auth-mobile-brand"><BrandMark /> SchoolOS</Link>
      <div className="auth-mobile-art" aria-hidden="true"><SchoolIllustration scene={mode === "register" ? "enrolment" : "library"} /></div>
      <div className="auth-form-wrap">
        <div className="mb-4">
          <Link href="/" className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border-2 border-ink bg-white hover:bg-canvas-lavender text-ink text-[13.5px] font-semibold transition">
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Home</span>
          </Link>
        </div>
        {children}
      </div>
    </main>
  </div>;
}
