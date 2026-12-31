import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import mysql from "mysql2/promise";

// Lightweight .env loader (zero extra dependencies)
const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

const DB_HOST = process.env.DB_HOST || "127.0.0.1";
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER || "root";
const DB_PASSWORD = process.env.DB_PASSWORD || "";
const DB_NAME = process.env.DB_NAME || "schoolos";

const DEFAULT_MODULES = [
  "students", "academics", "attendance", "fees",
  "exams", "timetable", "homework", "notices", "staff", "reports",
];

const ALL_PERMISSIONS = [
  ["dashboard.view", "View dashboard", "dashboard"],
  ["students.view", "View students", "students"],
  ["students.create", "Add students", "students"],
  ["students.update", "Edit & archive students", "students"],
  ["academics.view", "View classes & subjects", "academics"],
  ["academics.manage", "Manage classes, sections & calendar", "academics"],
  ["attendance.view", "View attendance reports", "attendance"],
  ["attendance.take", "Take daily attendance", "attendance"],
  ["attendance.correct", "Correct submitted attendance", "attendance"],
  ["fees.view", "View fee ledgers & reports", "fees"],
  ["fees.configure", "Configure fee heads & structures", "fees"],
  ["fees.collect", "Record offline fee receipts", "fees"],
  ["fees.refund", "Issue fee refunds / reversals", "fees"],
  ["exams.view", "View exams & results", "exams"],
  ["marks.enter", "Enter student marks", "exams"],
  ["results.publish", "Approve & publish results", "exams"],
  ["timetable.view", "View timetable", "timetable"],
  ["timetable.manage", "Edit timetable", "timetable"],
  ["homework.view", "View homework", "homework"],
  ["homework.manage", "Create & edit homework", "homework"],
  ["notices.view", "View notices", "notices"],
  ["notices.publish", "Publish notices", "notices"],
  ["staff.view", "View staff directory", "staff"],
  ["staff.manage", "Manage staff", "staff"],
  ["reports.export", "Export CSV reports", "reports"],
  ["settings.manage", "Manage school settings & roles", "settings"],
  ["parent.portal", "Access linked children portal", "parent"],
  ["student.portal", "Access personal student portal", "student"],
];

const ROLE_DEFS = {
  school_owner: ["School Owner", "Full school visibility, fees, academics, settings and users", ALL_PERMISSIONS.map((p) => p[0]).filter((c) => !["parent.portal", "student.portal"].includes(c))],
  principal: ["Principal", "Academic leadership, attendance, exams, staff and reports", ["dashboard.view","students.view","students.create","students.update","academics.view","academics.manage","attendance.view","attendance.take","attendance.correct","exams.view","marks.enter","results.publish","timetable.view","timetable.manage","homework.view","homework.manage","notices.view","notices.publish","staff.view","staff.manage","reports.export"]],
  administrator: ["Administrator", "Daily admissions, records, attendance, timetable and notices", ["dashboard.view","students.view","students.create","students.update","academics.view","academics.manage","attendance.view","attendance.correct","timetable.view","timetable.manage","notices.view","notices.publish","staff.view","reports.export"]],
  accountant: ["Accountant", "Offline counter fee collection, invoices, receipts and dues", ["dashboard.view","students.view","fees.view","fees.configure","fees.collect","fees.refund","notices.view","reports.export"]],
  teacher: ["Teacher", "Assigned classes, attendance, marks, timetable and homework", ["dashboard.view","students.view","academics.view","attendance.view","attendance.take","exams.view","marks.enter","timetable.view","homework.view","homework.manage","notices.view"]],
  parent: ["Parent / Guardian", "View linked children, attendance, fee receipts, homework and results", ["dashboard.view","parent.portal","notices.view","homework.view","timetable.view","exams.view"]],
  student: ["Student", "Personal timetable, homework, attendance, exams and notices", ["dashboard.view","student.portal","notices.view","homework.view","timetable.view","exams.view"]],
};

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

// Deterministic UUID v4-shaped IDs so db:init is idempotent
function sid(label) {
  const h = crypto.createHash("sha256").update(`schoolos:${label}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function run() {
  console.log(`Connecting to MySQL at ${DB_HOST}:${DB_PORT} as ${DB_USER}...`);
  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY_FILE
      ? fs.readFileSync(process.env.DB_SERVER_PUBLIC_KEY_FILE) : undefined,
    multipleStatements: true,
    charset: "utf8mb4",
  });

  const schemaSql = fs.readFileSync(path.join(process.cwd(), "database", "schema.sql"), "utf8");
  const adjustedSchema = schemaSql.replace(/`schoolos`/g, `\`${DB_NAME}\``);
  await conn.query(adjustedSchema);
  await conn.query(`USE \`${DB_NAME}\``);
  console.log(`Schema applied to database '${DB_NAME}'.`);

  // 1. Plans
  const plans = [
    ["plan-starter", "starter", "Starter", 79900, 799000, 100, 1024],
    ["plan-growth", "growth", "Growth", 249900, 2499000, 500, 5120],
    ["plan-pro", "pro", "Pro", 599900, 5999000, 2000, 20480],
    ["plan-ent", "enterprise", "Enterprise", 1299900, 12999000, 10000, 51200],
  ];
  for (const [k, code, name, mp, ap, lim, mb] of plans) {
    await conn.execute(
      `INSERT IGNORE INTO subscription_plans (id, code, name, monthly_price_paise, annual_price_paise, student_limit, storage_mb)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [sid(k), code, name, mp, ap, lim, mb]
    );
  }

  // 2. Permissions
  const permIds = {};
  for (const [code, label, mod] of ALL_PERMISSIONS) {
    const id = sid(`perm:${code}`);
    permIds[code] = id;
    await conn.execute(
      `INSERT IGNORE INTO permissions (id, code, label, module) VALUES (?, ?, ?, ?)`,
      [id, code, label, mod]
    );
  }

  // Public demo credentials must not be created in production.
  if (process.env.NODE_ENV === "production" || process.env.SCHOOLOS_DEMO_DATA === "false") {
    await conn.end();
    console.log("Schema, plans and permissions initialized without demo accounts.");
    return;
  }

  // 3. Super Admin user
  const superAdminId = sid("user:superadmin");
  await conn.execute(
    `INSERT IGNORE INTO users (id, full_name, email, phone, password_hash, is_super_admin)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [superAdminId, "Ankit Kumar (Super Admin)", "admin@schoolos.local", "9800000000", hashPassword("Admin@12345")]
  );

  // Check if demo school already seeded
  const [existing] = await conn.execute(`SELECT id FROM schools WHERE id = ?`, [sid("school:svm-patna")]);
  if (existing.length > 0) {
    console.log("Demo data already present. Nothing overwritten.");
    await conn.end();
    return;
  }

  // Helper to seed roles for a school
  async function createSchoolRoles(schoolId, slug) {
    const map = {};
    for (const [code, [name, desc, perms]] of Object.entries(ROLE_DEFS)) {
      const rId = sid(`role:${slug}:${code}`);
      map[code] = rId;
      await conn.execute(
        `INSERT INTO roles (id, school_id, code, name, description, is_system) VALUES (?, ?, ?, ?, ?, 1)`,
        [rId, schoolId, code, name, desc]
      );
      for (const pCode of perms) {
        if (permIds[pCode]) {
          await conn.execute(
            `INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)`,
            [rId, permIds[pCode]]
          );
        }
      }
    }
    return map;
  }

  async function addMember(schoolId, userId, roleId, key) {
    const memId = sid(`mem:${key}`);
    await conn.execute(
      `INSERT INTO school_memberships (id, school_id, user_id, status) VALUES (?, ?, ?, 'active')`,
      [memId, schoolId, userId]
    );
    await conn.execute(
      `INSERT INTO membership_roles (membership_id, role_id) VALUES (?, ?)`,
      [memId, roleId]
    );
  }

  // 4. Primary Demo School: Saraswati Vidya Mandir, Patna
  const s1 = sid("school:svm-patna");
  await conn.execute(
    `INSERT INTO schools (id, name, slug, board, affiliation_no, udise_code, phone, email, address, city, state, pincode, receipt_prefix, next_receipt_seq, enabled_modules, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      s1, "Saraswati Vidya Mandir", "svm-patna", "CBSE", "CBSE/BIH/330412", "10280104512",
      "0612-2548890", "office@svmpatna.demo", "Boring Road, Near Crossing, Patna", "Patna", "Bihar", "800001",
      "SVM", 5, JSON.stringify(DEFAULT_MODULES),
    ]
  );
  await conn.execute(
    `INSERT INTO subscriptions (id, school_id, plan_id, billing_cycle, status, start_date, renewal_date, student_limit, storage_mb)
     VALUES (?, ?, ?, 'annual', 'active', ?, ?, 500, 5120)`,
    [sid("sub:s1"), s1, sid("plan-growth"), isoDate(-60), isoDate(305)]
  );
  const s1Roles = await createSchoolRoles(s1, "svm-patna");

  // Users for School 1 (demo password: Demo@12345)
  const demoPw = hashPassword("Demo@12345");
  const users1 = [
    ["u1-owner", "Rajesh Prasad", "owner@svm.demo", "9431001001", "school_owner"],
    ["u1-principal", "Dr. Sunita Verma", "principal@svm.demo", "9431001002", "principal"],
    ["u1-accountant", "Manoj Tiwari", "accountant@svm.demo", "9431001003", "accountant"],
    ["u1-teacher1", "Priya Sharma", "teacher@svm.demo", "9431001004", "teacher"],
    ["u1-teacher2", "Vikash Kumar", "vikash@svm.demo", "9431001005", "teacher"],
    ["u1-parent1", "Ramesh Singh", "parent@svm.demo", "9431002001", "parent"],
    ["u1-student1", "Aarav Singh", "student@svm.demo", "9431003001", "student"],
  ];
  const uIds = {};
  for (const [k, name, email, phone, role] of users1) {
    uIds[k] = sid(`user:${k}`);
    await conn.execute(
      `INSERT INTO users (id, full_name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?)`,
      [uIds[k], name, email, phone, demoPw]
    );
    await addMember(s1, uIds[k], s1Roles[role], `s1:${k}`);
  }
  await addMember(s1, superAdminId, s1Roles.school_owner, "s1:superadmin");

  // Academic Year & Terms
  const ay1 = sid("s1:ay:2026-27");
  await conn.execute(
    `INSERT INTO academic_years (id, school_id, name, start_date, end_date, is_current) VALUES (?, ?, '2026-27', '2026-04-01', '2027-03-31', 1)`,
    [ay1, s1]
  );
  await conn.execute(
    `INSERT INTO terms (id, school_id, academic_year_id, name, start_date, end_date) VALUES
     (?, ?, ?, 'Term 1', '2026-04-01', '2026-09-30'),
     (?, ?, ?, 'Term 2', '2026-10-01', '2027-03-31')`,
    [sid("s1:t1"), s1, ay1, sid("s1:t2"), s1, ay1]
  );

  // Staff
  const stf1 = sid("s1:stf:priya");
  const stf2 = sid("s1:stf:vikash");
  const stf3 = sid("s1:stf:neha");
  const stf4 = sid("s1:stf:sunita");
  await conn.execute(
    `INSERT INTO staff (id, school_id, user_id, employee_code, full_name, designation, department, phone, email, joining_date) VALUES
     (?, ?, ?, 'EMP-001', 'Dr. Sunita Verma', 'Principal', 'Administration', '9431001002', 'principal@svm.demo', '2019-04-01'),
     (?, ?, ?, 'EMP-002', 'Priya Sharma', 'Class Teacher (Class 5A)', 'Mathematics', '9431001004', 'teacher@svm.demo', '2021-06-15'),
     (?, ?, ?, 'EMP-003', 'Vikash Kumar', 'Senior Teacher', 'Science', '9431001005', 'vikash@svm.demo', '2022-04-05'),
     (?, ?, NULL, 'EMP-004', 'Neha Kumari', 'Assistant Teacher', 'Hindi & English', '9431001006', 'neha@svm.demo', '2023-07-01')`,
    [stf4, s1, uIds["u1-principal"], stf1, s1, uIds["u1-teacher1"], stf2, s1, uIds["u1-teacher2"], stf3, s1]
  );

  // Classes & Sections
  const cls1 = sid("s1:cls:5");
  const cls2 = sid("s1:cls:6");
  const cls3 = sid("s1:cls:8");
  const cls4 = sid("s1:cls:10");
  await conn.execute(
    `INSERT INTO classes (id, school_id, name, sort_order) VALUES
     (?, ?, 'Class 5', 5),
     (?, ?, 'Class 6', 6),
     (?, ?, 'Class 8', 8),
     (?, ?, 'Class 10', 10)`,
    [cls1, s1, cls2, s1, cls3, s1, cls4, s1]
  );

  const sec5a = sid("s1:sec:5a");
  const sec5b = sid("s1:sec:5b");
  const sec6a = sid("s1:sec:6a");
  const sec8a = sid("s1:sec:8a");
  const sec10a = sid("s1:sec:10a");
  await conn.execute(
    `INSERT INTO sections (id, school_id, class_id, name, room_no, class_teacher_staff_id, capacity) VALUES
     (?, ?, ?, 'A', 'R-101', ?, 40),
     (?, ?, ?, 'B', 'R-102', ?, 40),
     (?, ?, ?, 'A', 'R-201', ?, 45),
     (?, ?, ?, 'A', 'R-301', ?, 45),
     (?, ?, ?, 'A', 'R-401', ?, 45)`,
    [sec5a, s1, cls1, stf1, sec5b, s1, cls1, stf3, sec6a, s1, cls2, stf2, sec8a, s1, cls3, stf2, sec10a, s1, cls4, stf4]
  );

  // Subjects
  const subjMath = sid("s1:sub:math");
  const subjSci = sid("s1:sub:sci");
  const subjEng = sid("s1:sub:eng");
  const subjHin = sid("s1:sub:hin");
  const subjSst = sid("s1:sub:sst");
  await conn.execute(
    `INSERT INTO subjects (id, school_id, name, code) VALUES
     (?, ?, 'Mathematics', 'MATH'),
     (?, ?, 'Science', 'SCI'),
     (?, ?, 'English', 'ENG'),
     (?, ?, 'Hindi', 'HIN'),
     (?, ?, 'Social Studies', 'SST')`,
    [subjMath, s1, subjSci, s1, subjEng, s1, subjHin, s1, subjSst, s1]
  );
  for (const cid of [cls1, cls2, cls3, cls4]) {
    for (const subId of [subjMath, subjSci, subjEng, subjHin, subjSst]) {
      await conn.execute(
        `INSERT INTO class_subjects (id, school_id, class_id, subject_id) VALUES (?, ?, ?, ?)`,
        [sid(`cs:${cid}:${subId}`), s1, cid, subId]
      );
    }
  }

  // Holidays
  await conn.execute(
    `INSERT INTO school_calendar_days (id, school_id, day_date, day_type, title) VALUES
     (?, ?, '2027-01-26', 'holiday', 'Republic Day'),
     (?, ?, '2027-03-22', 'holiday', 'Bihar Diwas'),
     (?, ?, '2027-01-14', 'holiday', 'Makar Sankranti')`,
    [sid("s1:h1"), s1, sid("s1:h2"), s1, sid("s1:h3"), s1]
  );

  // Guardians (Ramesh Singh linked to TWO siblings!)
  const g1 = sid("s1:g:ramesh");
  const g2 = sid("s1:g:meena");
  const g3 = sid("s1:g:sanjay");
  const g4 = sid("s1:g:kavita");
  await conn.execute(
    `INSERT INTO guardians (id, school_id, user_id, full_name, phone, email, address, occupation) VALUES
     (?, ?, ?, 'Ramesh Singh', '9431002001', 'parent@svm.demo', 'Kankarbagh Colony, Patna', 'Business'),
     (?, ?, NULL, 'Meena Devi', '9431002002', NULL, 'Bailey Road, Patna', 'Homemaker'),
     (?, ?, NULL, 'Sanjay Yadav', '9431002003', NULL, 'Danapur, Patna', 'Govt. Service'),
     (?, ?, NULL, 'Kavita Mishra', '9431002004', NULL, 'Rajendra Nagar, Patna', 'Bank Officer')`,
    [g1, s1, uIds["u1-parent1"], g2, s1, g3, s1, g4, s1]
  );

  // Students (12 students across classes)
  const studentRows = [
    ["stu1", "SVM-2026-001", "Aarav Singh", "2015-05-14", "Male", "B+", cls1, sec5a, 1, g1, "Father", uIds["u1-student1"]],
    ["stu2", "SVM-2026-002", "Ananya Singh", "2014-08-22", "Female", "B+", cls2, sec6a, 1, g1, "Father", null],
    ["stu3", "SVM-2026-003", "Rohan Kumawat", "2015-02-11", "Male", "O+", cls1, sec5a, 2, g2, "Mother", null],
    ["stu4", "SVM-2026-004", "Sneha Kumari", "2015-11-04", "Female", "A+", cls1, sec5a, 3, g3, "Father", null],
    ["stu5", "SVM-2026-005", "Aditya Narayan", "2015-07-19", "Male", "AB+", cls1, sec5a, 4, g4, "Mother", null],
    ["stu6", "SVM-2026-006", "Pooja Bharti", "2015-03-28", "Female", "O+", cls1, sec5a, 5, g2, "Mother", null],
    ["stu7", "SVM-2026-007", "Vivek Ranjan", "2015-09-09", "Male", "A+", cls1, sec5b, 1, g3, "Father", null],
    ["stu8", "SVM-2026-008", "Divya Sinha", "2014-01-17", "Female", "B-", cls2, sec6a, 2, g4, "Mother", null],
    ["stu9", "SVM-2026-009", "Harshvardhan Jha", "2012-06-30", "Male", "O+", cls3, sec8a, 1, g3, "Father", null],
    ["stu10", "SVM-2026-010", "Khushi Verma", "2012-10-12", "Female", "A-", cls3, sec8a, 2, g4, "Mother", null],
    ["stu11", "SVM-2026-011", "Siddharth Gupta", "2010-04-05", "Male", "B+", cls4, sec10a, 1, g2, "Mother", null],
    ["stu12", "SVM-2026-012", "Ishita Thakur", "2010-12-20", "Female", "O+", cls4, sec10a, 2, g4, "Mother", null],
  ];

  const stIds = {};
  for (const [k, adm, name, dob, gender, bg, cid, secId, roll, gid, rel, userId] of studentRows) {
    const id = sid(`s1:${k}`);
    stIds[k] = id;
    await conn.execute(
      `INSERT INTO students (id, school_id, user_id, admission_no, full_name, dob, gender, blood_group, admission_date, class_id, section_id, roll_no, academic_year_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-04-02', ?, ?, ?, ?, 'active')`,
      [id, s1, userId, adm, name, dob, gender, bg, cid, secId, roll, ay1]
    );
    await conn.execute(
      `INSERT INTO student_guardians (student_id, guardian_id, relationship, is_primary, is_emergency) VALUES (?, ?, ?, 1, 1)`,
      [id, gid, rel]
    );
    await conn.execute(
      `INSERT INTO enrolments (id, school_id, student_id, academic_year_id, class_id, section_id, roll_no, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
      [sid(`enr:${k}`), s1, id, ay1, cid, secId, roll]
    );
  }

  // Attendance sessions for Class 5A (last 3 days)
  const cls5aStudents = ["stu1", "stu3", "stu4", "stu5", "stu6"];
  for (const offset of [-2, -1, 0]) {
    const dt = isoDate(offset);
    const sessId = sid(`s1:att:5a:${dt}`);
    await conn.execute(
      `INSERT INTO attendance_sessions (id, school_id, section_id, session_date, submitted_by, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [sessId, s1, sec5a, dt, uIds["u1-teacher1"], offset === 0 ? "Morning roll call completed" : null]
    );
    for (let i = 0; i < cls5aStudents.length; i++) {
      const status = offset === 0 && i === 2 ? "absent" : offset === -1 && i === 3 ? "late" : "present";
      await conn.execute(
        `INSERT INTO attendance_records (id, school_id, session_id, student_id, status, remark)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sid(`ar:${dt}:${i}`), s1, sessId, stIds[cls5aStudents[i]], status, status === "absent" ? "Parent informed via phone" : null]
      );
    }
  }

  // Fee Heads & Structures (NO online gateway / NO Razorpay)
  const fhTuition = sid("s1:fh:tuition");
  const fhTransport = sid("s1:fh:transport");
  const fhExam = sid("s1:fh:exam");
  const fhAnnual = sid("s1:fh:annual");
  await conn.execute(
    `INSERT INTO fee_heads (id, school_id, name, description) VALUES
     (?, ?, 'Tuition Fee', 'Monthly academic tuition fee'),
     (?, ?, 'Transport Fee', 'Optional school bus service'),
     (?, ?, 'Exam Fee', 'Term examination charge'),
     (?, ?, 'Annual Charges', 'Yearly development and library charges')`,
    [fhTuition, s1, fhTransport, s1, fhExam, s1, fhAnnual, s1]
  );

  const fs5 = sid("s1:fs:5");
  await conn.execute(
    `INSERT INTO fee_structures (id, school_id, academic_year_id, class_id, name, frequency)
     VALUES (?, ?, ?, ?, 'Class 5 Monthly Fee', 'monthly')`,
    [fs5, s1, ay1, cls1]
  );
  await conn.execute(
    `INSERT INTO fee_structure_items (id, school_id, fee_structure_id, fee_head_id, amount_paise) VALUES
     (?, ?, ?, ?, 150000),
     (?, ?, ?, ?, 60000)`,
    [sid("s1:fsi:1"), s1, fs5, fhTuition, sid("s1:fsi:2"), s1, fs5, fhTransport]
  );

  // Invoices & offline counter payments
  const invConfigs = [
    ["inv1", "stu1", "INV-2026-001", "December 2026 Fee", 210000, 0, 210000, "paid"],
    ["inv2", "stu2", "INV-2026-002", "December 2026 Fee", 240000, 0, 120000, "partial"],
    ["inv3", "stu3", "INV-2026-003", "December 2026 Fee", 150000, 0, 150000, "paid"],
    ["inv4", "stu4", "INV-2026-004", "December 2026 Fee", 210000, 30000, 0, "unpaid"],
    ["inv5", "stu5", "INV-2026-005", "December 2026 Fee", 150000, 0, 0, "unpaid"],
    ["inv6", "stu8", "INV-2026-006", "December 2026 Fee", 240000, 0, 240000, "paid"],
    ["inv7", "stu11", "INV-2026-007", "December 2026 Fee", 320000, 0, 0, "unpaid"],
  ];
  const invIds = {};
  for (const [k, stuK, invNo, label, sub, disc, paid, status] of invConfigs) {
    const id = sid(`s1:${k}`);
    invIds[k] = id;
    const total = sub - disc;
    await conn.execute(
      `INSERT INTO fee_invoices (id, school_id, student_id, academic_year_id, invoice_no, billing_label, due_date, subtotal_paise, discount_paise, late_fee_paise, total_paise, paid_paise, status, discount_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [id, s1, stIds[stuK], ay1, invNo, label, isoDate(10), sub, disc, total, paid, status, disc > 0 ? "Sibling scholarship" : null]
    );
    await conn.execute(
      `INSERT INTO fee_invoice_items (id, school_id, invoice_id, fee_head_id, label, amount_paise)
       VALUES (?, ?, ?, ?, 'Tuition Fee', ?)`,
      [sid(`invi:${k}`), s1, id, fhTuition, sub]
    );
  }

  const payConfigs = [
    ["p1", "stu1", "inv1", "SVM-0001", 210000, -3, "Cash at office counter"],
    ["p2", "stu2", "inv2", "SVM-0002", 120000, -1, "Cash (part payment, balance due)"],
    ["p3", "stu3", "inv3", "SVM-0003", 150000, 0, "Cheque #442198 - SBI Patna"],
    ["p4", "stu8", "inv6", "SVM-0004", 240000, 0, "Cash at office counter"],
  ];
  for (const [k, stuK, invK, rNo, amt, off, note] of payConfigs) {
    const pid = sid(`s1:${k}`);
    await conn.execute(
      `INSERT INTO payments (id, school_id, student_id, receipt_no, amount_paise, paid_on, reference_note, collected_by, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed')`,
      [pid, s1, stIds[stuK], rNo, amt, isoDate(off), note, uIds["u1-accountant"]]
    );
    await conn.execute(
      `INSERT INTO payment_allocations (id, school_id, payment_id, invoice_id, amount_paise)
       VALUES (?, ?, ?, ?, ?)`,
      [sid(`pa:${k}`), s1, pid, invIds[invK], amt]
    );
  }

  // Grading Scheme & Exam
  await conn.execute(
    `INSERT INTO grading_schemes (id, school_id, name, bands_json, is_default) VALUES (?, ?, 'CBSE 7-Band', ?, 1)`,
    [
      sid("s1:gs1"), s1,
      JSON.stringify([
        { grade: "A+", min: 90, label: "Outstanding" },
        { grade: "A", min: 80, label: "Excellent" },
        { grade: "B+", min: 70, label: "Very Good" },
        { grade: "B", min: 60, label: "Good" },
        { grade: "C", min: 50, label: "Average" },
        { grade: "D", min: 33, label: "Pass" },
        { grade: "F", min: 0, label: "Needs Improvement" },
      ]),
    ]
  );

  const ex1 = sid("s1:exam:u1");
  await conn.execute(
    `INSERT INTO exams (id, school_id, academic_year_id, class_id, name, exam_type, start_date, end_date, status)
     VALUES (?, ?, ?, ?, 'Unit Test 2 - Class 5', 'unit_test', ?, ?, 'published')`,
    [ex1, s1, ay1, cls1, isoDate(-15), isoDate(-12)]
  );
  const exSubMath = sid("s1:exs:math");
  const exSubSci = sid("s1:exs:sci");
  const exSubEng = sid("s1:exs:eng");
  await conn.execute(
    `INSERT INTO exam_subjects (id, school_id, exam_id, subject_id, max_marks, pass_marks) VALUES
     (?, ?, ?, ?, 100, 33),
     (?, ?, ?, ?, 100, 33),
     (?, ?, ?, ?, 100, 33)`,
    [exSubMath, s1, ex1, subjMath, exSubSci, s1, ex1, subjSci, exSubEng, s1, ex1, subjEng]
  );
  const sampleMarks = [
    ["stu1", 92, 88, 85],
    ["stu3", 78, 82, 74],
    ["stu4", 65, 71, 69],
    ["stu5", 95, 91, 89],
    ["stu6", 81, 79, 86],
  ];
  for (const [k, m1, m2, m3] of sampleMarks) {
    await conn.execute(
      `INSERT INTO marks (id, school_id, exam_subject_id, student_id, marks_obtained, entered_by) VALUES
       (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)`,
      [
        sid(`mk:${k}:m`), s1, exSubMath, stIds[k], m1, uIds["u1-teacher1"],
        sid(`mk:${k}:s`), s1, exSubSci, stIds[k], m2, uIds["u1-teacher1"],
        sid(`mk:${k}:e`), s1, exSubEng, stIds[k], m3, uIds["u1-teacher1"],
      ]
    );
  }

  // Timetable periods & sample schedule for Class 5A
  const periods = [
    [1, "Period 1", "08:30", "09:15"],
    [2, "Period 2", "09:15", "10:00"],
    [3, "Period 3", "10:00", "10:45"],
    [4, "Period 4", "11:05", "11:50"],
    [5, "Period 5", "11:50", "12:35"],
    [6, "Period 6", "12:35", "13:20"],
  ];
  const pIds = {};
  for (const [no, lbl, st, en] of periods) {
    pIds[no] = sid(`s1:per:${no}`);
    await conn.execute(
      `INSERT INTO timetable_periods (id, school_id, period_no, label, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)`,
      [pIds[no], s1, no, lbl, st, en]
    );
  }
  const slotData = [
    [1, 1, subjMath, stf1], [1, 2, subjSci, stf2], [1, 3, subjEng, stf3], [1, 4, subjHin, stf3],
    [2, 1, subjSci, stf2], [2, 2, subjMath, stf1], [2, 3, subjSst, stf4], [2, 4, subjEng, stf3],
    [3, 1, subjMath, stf1], [3, 2, subjEng, stf3], [3, 3, subjSci, stf2], [3, 4, subjHin, stf3],
    [4, 1, subjEng, stf3], [4, 2, subjMath, stf1], [4, 3, subjHin, stf3], [4, 4, subjSst, stf4],
    [5, 1, subjMath, stf1], [5, 2, subjSci, stf2], [5, 3, subjSst, stf4], [5, 4, subjEng, stf3],
  ];
  for (const [dow, pno, subId, stfId] of slotData) {
    await conn.execute(
      `INSERT INTO timetable_entries (id, school_id, section_id, day_of_week, period_id, subject_id, staff_id, room_no)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'R-101')`,
      [sid(`tte:5a:${dow}:${pno}`), s1, sec5a, dow, pIds[pno], subId, stfId]
    );
  }

  // Homework
  await conn.execute(
    `INSERT INTO homework (id, school_id, section_id, subject_id, title, instructions, due_date, created_by) VALUES
     (?, ?, ?, ?, 'Fractions Worksheet (Ex 4.2)', 'Solve questions 1 to 10 neatly in your maths notebook. Show steps clearly.', ?, ?),
     (?, ?, ?, ?, 'Plant Life Diagram', 'Draw and label parts of a flower in your science copy with pencil colors.', ?, ?)`,
    [
      sid("s1:hw1"), s1, sec5a, subjMath, isoDate(2), uIds["u1-teacher1"],
      sid("s1:hw2"), s1, sec5a, subjSci, isoDate(4), uIds["u1-teacher2"],
    ]
  );

  // Notices
  await conn.execute(
    `INSERT INTO notices (id, school_id, title, body, audience, status, published_by, published_at) VALUES
     (?, ?, 'Parent-Teacher Meeting on Saturday', 'PTM for Classes 5 to 10 will be held this Saturday from 9:00 AM to 1:00 PM. Unit Test 2 report cards will be shared in person.', 'parents', 'published', ?, NOW()),
     (?, ?, 'Winter Timings Notice', 'From 2nd January, morning assembly begins at 8:30 AM sharp. Students must wear full winter uniform.', 'all', 'published', ?, NOW())`,
    [sid("s1:n1"), s1, uIds["u1-principal"], sid("s1:n2"), s1, uIds["u1-owner"]]
  );

  await conn.execute(
    `INSERT INTO notifications (id, school_id, user_id, title, message, kind, is_read) VALUES
     (?, ?, ?, 'Fee receipt generated', 'Offline counter receipt SVM-0001 for ₹2,100 has been saved for Aarav Singh.', 'fee', 0),
     (?, ?, ?, 'Unit Test 2 results published', 'Class 5 Unit Test 2 marks and report cards are now available in the Parent Portal.', 'exam', 0)`,
    [sid("s1:nf1"), s1, uIds["u1-parent1"], sid("s1:nf2"), s1, uIds["u1-parent1"]]
  );

  await conn.execute(
    `INSERT INTO audit_logs (id, school_id, user_id, action, entity_type, entity_id, summary) VALUES
     (?, ?, ?, 'school.seeded', 'school', ?, 'Initial demo school data seeded in MySQL'),
     (?, ?, ?, 'fee.payment_recorded', 'payment', ?, 'Recorded offline receipt SVM-0004 (₹2,400) for Divya Sinha')`,
    [sid("s1:al1"), s1, superAdminId, s1, sid("s1:al2"), s1, uIds["u1-accountant"], sid("s1:p4")]
  );

  // 5. Second Isolated School: Nalanda Public School, Gaya (proves strict multi-tenant isolation!)
  const s2 = sid("school:nalanda-gaya");
  await conn.execute(
    `INSERT INTO schools (id, name, slug, board, phone, email, address, city, state, pincode, receipt_prefix, next_receipt_seq, enabled_modules, status)
     VALUES (?, ?, ?, 'BSEB', '0631-2441230', 'hello@nalandagaya.demo', 'Station Road, Gaya', 'Gaya', 'Bihar', '823001', 'NPS', 1, ?, 'trial')`,
    [s2, "Nalanda Public School", "nalanda-gaya", JSON.stringify(DEFAULT_MODULES)]
  );
  await conn.execute(
    `INSERT INTO subscriptions (id, school_id, plan_id, billing_cycle, status, start_date, renewal_date, student_limit, storage_mb)
     VALUES (?, ?, ?, 'monthly', 'trial', ?, ?, 100, 1024)`,
    [sid("sub:s2"), s2, sid("plan-starter"), isoDate(-10), isoDate(20)]
  );
  const s2Roles = await createSchoolRoles(s2, "nalanda-gaya");
  const u2Owner = sid("user:u2-owner");
  await conn.execute(
    `INSERT INTO users (id, full_name, email, phone, password_hash) VALUES (?, 'Santosh Kumar', 'owner@nalanda.demo', '9431999001', ?)`,
    [u2Owner, demoPw]
  );
  await addMember(s2, u2Owner, s2Roles.school_owner, "s2:owner");
  await addMember(s2, superAdminId, s2Roles.school_owner, "s2:superadmin");

  const ay2 = sid("s2:ay:2026-27");
  const cls2a = sid("s2:cls:7");
  const sec2a = sid("s2:sec:7a");
  await conn.execute(
    `INSERT INTO academic_years (id, school_id, name, start_date, end_date, is_current) VALUES (?, ?, '2026-27', '2026-04-01', '2027-03-31', 1)`,
    [ay2, s2]
  );
  await conn.execute(`INSERT INTO classes (id, school_id, name, sort_order) VALUES (?, ?, 'Class 7', 7)`, [cls2a, s2]);
  await conn.execute(`INSERT INTO sections (id, school_id, class_id, name, room_no, capacity) VALUES (?, ?, ?, 'A', 'G-1', 40)`, [sec2a, s2, cls2a]);
  await conn.execute(
    `INSERT INTO students (id, school_id, admission_no, full_name, dob, gender, admission_date, class_id, section_id, roll_no, academic_year_id, status)
     VALUES (?, ?, 'NPS-001', 'Karan Mahto', '2013-02-14', 'Male', '2026-04-05', ?, ?, 1, ?, 'active')`,
    [sid("s2:stu1"), s2, cls2a, sec2a, ay2]
  );

  await conn.end();
  console.log("\nSchoolOS MySQL initialization complete!");
  console.log("Demo Accounts (all use password: Demo@12345, except Super Admin: Admin@12345):");
  console.log("  Super Admin : admin@schoolos.local  / Admin@12345");
  console.log("  School Owner: owner@svm.demo        / Demo@12345");
  console.log("  Principal   : principal@svm.demo    / Demo@12345");
  console.log("  Accountant  : accountant@svm.demo   / Demo@12345");
  console.log("  Teacher     : teacher@svm.demo      / Demo@12345");
  console.log("  Parent      : parent@svm.demo       / Demo@12345");
  console.log("  Student     : student@svm.demo      / Demo@12345");
  console.log("  School 2    : owner@nalanda.demo    / Demo@12345 (isolated tenant)");
}

run().catch((err) => {
  console.error("Failed to initialize MySQL:", err.message);
  process.exit(1);
});
