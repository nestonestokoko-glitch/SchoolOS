import type { Metadata } from "next";
import "@fontsource/eb-garamond/latin-400.css";
import "@fontsource/eb-garamond/latin-400-italic.css";
import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-500.css";
import "@fontsource/figtree/latin-600.css";
import "@fontsource/figtree/latin-700.css";
import "./globals.css";
import "./illustration-theme.css";
import { AppProvider } from "@/components/AppContext";

export const metadata: Metadata = {
  title: "SchoolOS | School Management",
  description:
    "Easy-to-use multi-tenant school management software powered by MySQL for admissions, attendance, offline fee receipts, exams, timetable, homework, and parent portal.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
