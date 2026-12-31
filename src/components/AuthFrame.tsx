import Link from "next/link";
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
      <div className="auth-form-wrap">{children}</div>
    </main>
  </div>;
}
