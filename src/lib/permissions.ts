export interface PermissionDef {
  code: string;
  label: string;
  module: string;
}

export const ALL_PERMISSIONS: PermissionDef[] = [
  { code: "dashboard.view", label: "View dashboard", module: "dashboard" },
  { code: "students.view", label: "View students", module: "students" },
  { code: "students.create", label: "Add students", module: "students" },
  { code: "students.update", label: "Edit & archive students", module: "students" },
  { code: "academics.view", label: "View classes & subjects", module: "academics" },
  { code: "academics.manage", label: "Manage classes, sections & calendar", module: "academics" },
  { code: "attendance.view", label: "View attendance reports", module: "attendance" },
  { code: "attendance.take", label: "Take daily attendance", module: "attendance" },
  { code: "attendance.correct", label: "Correct submitted attendance", module: "attendance" },
  { code: "fees.view", label: "View fee ledgers & reports", module: "fees" },
  { code: "fees.configure", label: "Configure fee heads & structures", module: "fees" },
  { code: "fees.collect", label: "Record offline fee receipts", module: "fees" },
  { code: "fees.refund", label: "Issue fee refunds / reversals", module: "fees" },
  { code: "exams.view", label: "View exams & results", module: "exams" },
  { code: "marks.enter", label: "Enter student marks", module: "exams" },
  { code: "results.publish", label: "Approve & publish results", module: "exams" },
  { code: "timetable.view", label: "View timetable", module: "timetable" },
  { code: "timetable.manage", label: "Edit timetable", module: "timetable" },
  { code: "homework.view", label: "View homework", module: "homework" },
  { code: "homework.manage", label: "Create & edit homework", module: "homework" },
  { code: "notices.view", label: "View notices", module: "notices" },
  { code: "notices.publish", label: "Publish notices", module: "notices" },
  { code: "staff.view", label: "View staff directory", module: "staff" },
  { code: "staff.manage", label: "Manage staff", module: "staff" },
  { code: "reports.export", label: "Export CSV reports", module: "reports" },
  { code: "settings.manage", label: "Manage school settings & roles", module: "settings" },
  { code: "parent.portal", label: "Access linked children portal", module: "parent" },
  { code: "student.portal", label: "Access personal student portal", module: "student" },
];

export const DEFAULT_ROLE_MATRIX: Record<string, { name: string; description: string; perms: string[] }> = {
  school_owner: {
    name: "School Owner",
    description: "Full school visibility, fees, academics, settings and users",
    perms: ALL_PERMISSIONS.filter((p) => !["parent.portal", "student.portal"].includes(p.code)).map((p) => p.code),
  },
  principal: {
    name: "Principal",
    description: "Academic leadership, attendance, exams, staff and reports",
    perms: [
      "dashboard.view",
      "students.view", "students.create", "students.update",
      "academics.view", "academics.manage",
      "attendance.view", "attendance.take", "attendance.correct",
      "exams.view", "marks.enter", "results.publish",
      "timetable.view", "timetable.manage",
      "homework.view", "homework.manage",
      "notices.view", "notices.publish",
      "staff.view", "staff.manage",
      "reports.export",
    ],
  },
  administrator: {
    name: "Administrator",
    description: "Daily admissions, records, attendance, timetable and notices",
    perms: [
      "dashboard.view",
      "students.view", "students.create", "students.update",
      "academics.view", "academics.manage",
      "attendance.view", "attendance.correct",
      "timetable.view", "timetable.manage",
      "notices.view", "notices.publish",
      "staff.view", "reports.export",
    ],
  },
  accountant: {
    name: "Accountant",
    description: "Offline counter fee collection, invoices, receipts and dues",
    perms: [
      "dashboard.view",
      "students.view",
      "fees.view", "fees.configure", "fees.collect", "fees.refund",
      "notices.view",
      "reports.export",
    ],
  },
  teacher: {
    name: "Teacher",
    description: "Assigned classes, attendance, marks, timetable and homework (no financial totals)",
    perms: [
      "dashboard.view",
      "students.view",
      "academics.view",
      "attendance.view", "attendance.take",
      "exams.view", "marks.enter",
      "timetable.view",
      "homework.view", "homework.manage",
      "notices.view",
    ],
  },
  parent: {
    name: "Parent / Guardian",
    description: "View linked children, attendance, fee receipts, homework and results",
    perms: ["dashboard.view", "parent.portal", "notices.view", "homework.view", "timetable.view", "exams.view"],
  },
  student: {
    name: "Student",
    description: "Personal timetable, homework, attendance, exams and notices",
    perms: ["dashboard.view", "student.portal", "notices.view", "homework.view", "timetable.view", "exams.view"],
  },
};

export const ALL_MODULE_KEYS = [
  "students",
  "academics",
  "attendance",
  "fees",
  "exams",
  "timetable",
  "homework",
  "notices",
  "staff",
  "reports",
] as const;

export type ModuleKey = (typeof ALL_MODULE_KEYS)[number];
