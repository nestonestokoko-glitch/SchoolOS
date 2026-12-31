import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { SchoolIllustration, SchoolScene } from "@/components/SchoolIllustration";
import { AndroidInstallPrompt } from "@/components/AndroidInstallPrompt";
import { getSessionContext } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const features: { title: string; copy: string; scene: SchoolScene; tone: string }[] = [
  { title: "Students & families", copy: "Keep admissions, student profiles and guardian contacts together.", scene: "students", tone: "lilac" },
  { title: "Daily attendance", copy: "Take roll calls and spot attendance trends across classes.", scene: "attendance", tone: "mint" },
  { title: "Fees & receipts", copy: "Track balances and record payments at the school office.", scene: "fees", tone: "peach" },
  { title: "Teaching & learning", copy: "Organize homework, timetables, exams and report cards.", scene: "learning", tone: "blue" },
];

const dayFeatures: { title: string; copy: string; scene: SchoolScene; tone: string }[] = [
  { title: "Plan the school day", copy: "Coordinate classes, subjects, teachers and schedules.", scene: "timetable", tone: "mint" },
  { title: "Share the latest news", copy: "Keep your school community up to date with notices.", scene: "notices", tone: "peach" },
  { title: "Understand progress", copy: "Review school reports and export the data you need.", scene: "reports", tone: "lilac" },
];

function FeatureCard({ title, copy, scene, tone }: typeof features[number]) {
  return <article className={`illustrated-card tone-${tone}`}>
    <div className="card-art"><SchoolIllustration scene={scene} /></div>
    <div className="card-copy"><h3>{title}</h3><p>{copy}</p></div>
  </article>;
}

export default async function LandingPage() {
  const session = await getSessionContext().catch(() => null);
  if (session) {
    if (session.permissions.includes("parent.portal") || session.permissions.includes("student.portal")) redirect("/portal");
    if (session.isSuperAdmin && !session.schoolId) redirect("/admin");
    redirect("/dashboard");
  }

  return <div className="public-site">
    <div className="public-masthead">
      <header className="public-header public-container">
        <div className="public-nav">
          <Link href="/" className="public-brand"><BrandMark />SchoolOS</Link>
          <nav aria-label="Main navigation"><a href="#tools">School tools</a><a href="#school-day">School day</a></nav>
          <div className="public-nav-actions"><Link href="/login" className="text-action">Log in</Link><Link href="/register" className="action-primary">Register school</Link></div>
        </div>
      </header>
      <main className="public-hero public-container">
        <div className="public-hero-copy">
          <p className="editorial-kicker"><span className="kicker-dot" /> School management</p>
          <h1>School life, <em>beautifully organized.</em></h1>
          <p className="public-hero-lead">Bring students, teachers and daily operations together in one clear school workspace.</p>
          <div className="public-actions"><Link href="/register" className="action-primary">Create a school <ArrowRight size={18} /></Link><Link href="/login" className="action-secondary">Open workspace <ArrowUpRight size={17} /></Link></div>
        </div>
        <div className="hero-artwork"><SchoolIllustration label="Hand-drawn school campus with students, trees and a floating balloon" /></div>
      </main>
    </div>
    <section className="public-tools public-container" id="tools">
      <div className="public-section-heading"><p className="editorial-kicker">School tools</p><h2>Everything in its place.</h2><p>Practical tools for the people who keep your school moving.</p></div>
      <div className="public-feature-grid">{features.map(feature => <FeatureCard key={feature.title} {...feature} />)}</div>
    </section>
    <section className="public-day" id="school-day">
      <div className="public-container">
        <div className="public-section-heading"><p className="editorial-kicker">A connected school day</p><h2>From planning to progress.</h2><p>Keep the whole school in the loop, every day.</p></div>
        <div className="public-day-grid">{dayFeatures.map(feature => <FeatureCard key={feature.title} {...feature} />)}</div>
      </div>
    </section>
    <section className="public-workspace" id="workspace"><div className="public-container workspace-chamber">
      <div><p className="editorial-kicker">Your workspace</p><h2>Ready for the school day?</h2><p>Sign in to see your dashboard or create a workspace for your team.</p>
        <div className="public-actions"><Link href="/register" className="action-primary">Register school <ArrowRight size={18} /></Link><Link href="/login" className="action-secondary">Log in</Link></div>
      </div>
      <div className="workspace-chamber-art"><SchoolIllustration scene="library" /></div>
    </div></section>
    <footer className="public-footer"><div className="public-container"><Link href="/" className="public-brand"><BrandMark />SchoolOS</Link><span>School management workspace</span></div></footer>
    <AndroidInstallPrompt />
  </div>;
}
