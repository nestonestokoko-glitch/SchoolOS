import { PoolConnection, RowDataPacket } from "mysql2/promise";
import { ALL_MODULE_KEYS, ALL_PERMISSIONS, DEFAULT_ROLE_MATRIX } from "./permissions";
import { newId, slugify, todayISO } from "./format";

export async function provisionSchoolDefaults(
  conn: PoolConnection,
  params: {
    schoolName: string;
    city?: string;
    state?: string;
    board?: string;
    phone?: string;
    email?: string;
    ownerUserId: string;
    planCode?: string;
  }
): Promise<{ schoolId: string; slug: string; ownerRoleId: string }> {
  const schoolId = newId();
  const baseSlug = slugify(params.schoolName) || "school";
  const slug = `${baseSlug}-${schoolId.slice(0, 4)}`;
  const receiptPrefix = (baseSlug.replace(/[^a-z]/g, "").slice(0, 3) || "SCH").toUpperCase();

  await conn.execute(
    `INSERT INTO schools (id, name, slug, board, phone, email, city, state, receipt_prefix, next_receipt_seq, enabled_modules, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'trial')`,
    [
      schoolId,
      params.schoolName,
      slug,
      params.board || "CBSE",
      params.phone || null,
      params.email || null,
      params.city || null,
      params.state || "Bihar",
      receiptPrefix,
      JSON.stringify([...ALL_MODULE_KEYS]),
    ]
  );

  // Ensure all permissions exist
  const permMap = new Map<string, string>();
  const [existingPerms] = await conn.execute<RowDataPacket[]>("SELECT id, code FROM permissions");
  for (const row of existingPerms) permMap.set(String(row.code), String(row.id));
  for (const p of ALL_PERMISSIONS) {
    if (!permMap.has(p.code)) {
      const id = newId();
      await conn.execute("INSERT IGNORE INTO permissions (id, code, label, module) VALUES (?, ?, ?, ?)", [
        id,
        p.code,
        p.label,
        p.module,
      ]);
      permMap.set(p.code, id);
    }
  }

  // Create default roles for this school
  let ownerRoleId = "";
  for (const [code, def] of Object.entries(DEFAULT_ROLE_MATRIX)) {
    const roleId = newId();
    if (code === "school_owner") ownerRoleId = roleId;
    await conn.execute(
      `INSERT INTO roles (id, school_id, code, name, description, is_system) VALUES (?, ?, ?, ?, ?, 1)`,
      [roleId, schoolId, code, def.name, def.description]
    );
    for (const pCode of def.perms) {
      const pId = permMap.get(pCode);
      if (pId) {
        await conn.execute(`INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)`, [
          roleId,
          pId,
        ]);
      }
    }
  }

  // Assign owner membership
  const memId = newId();
  await conn.execute(
    `INSERT INTO school_memberships (id, school_id, user_id, status) VALUES (?, ?, ?, 'active')`,
    [memId, schoolId, params.ownerUserId]
  );
  await conn.execute(`INSERT INTO membership_roles (membership_id, role_id) VALUES (?, ?)`, [memId, ownerRoleId]);

  // Attach subscription plan if available
  const [planRows] = await conn.execute<RowDataPacket[]>(
    `SELECT id, student_limit, storage_mb FROM subscription_plans WHERE code = ? LIMIT 1`,
    [params.planCode || "growth"]
  );
  if (planRows[0]) {
    const start = todayISO();
    const renew = new Date();
    renew.setDate(renew.getDate() + 30);
    await conn.execute(
      `INSERT INTO subscriptions (id, school_id, plan_id, billing_cycle, status, start_date, renewal_date, student_limit, storage_mb)
       VALUES (?, ?, ?, 'monthly', 'trial', ?, ?, ?, ?)`,
      [newId(), schoolId, planRows[0].id, start, renew.toISOString().slice(0, 10), planRows[0].student_limit, planRows[0].storage_mb]
    );
  }

  // Seed default Academic Year, Fee Heads, Grading Scheme, and Periods
  const ayId = newId();
  const year = new Date().getFullYear();
  await conn.execute(
    `INSERT INTO academic_years (id, school_id, name, start_date, end_date, is_current)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [ayId, schoolId, `${year}-${String((year + 1) % 100).padStart(2, "0")}`, `${year}-04-01`, `${year + 1}-03-31`]
  );

  for (const [name, desc] of [
    ["Tuition Fee", "Monthly academic tuition fee"],
    ["Admission Fee", "One-time admission charge"],
    ["Exam Fee", "Term examination charge"],
    ["Transport Fee", "Optional bus / van service"],
  ]) {
    await conn.execute(
      `INSERT IGNORE INTO fee_heads (id, school_id, name, description) VALUES (?, ?, ?, ?)`,
      [newId(), schoolId, name, desc]
    );
  }

  await conn.execute(
    `INSERT INTO grading_schemes (id, school_id, name, bands_json, is_default) VALUES (?, ?, 'Standard 7-Band', ?, 1)`,
    [
      newId(),
      schoolId,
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

  const defaultPeriods: [number, string, string, string][] = [
    [1, "Period 1", "08:30", "09:15"],
    [2, "Period 2", "09:15", "10:00"],
    [3, "Period 3", "10:00", "10:45"],
    [4, "Period 4", "11:05", "11:50"],
    [5, "Period 5", "11:50", "12:35"],
    [6, "Period 6", "12:35", "13:20"],
  ];
  for (const [no, lbl, st, en] of defaultPeriods) {
    await conn.execute(
      `INSERT INTO timetable_periods (id, school_id, period_no, label, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)`,
      [newId(), schoolId, no, lbl, st, en]
    );
  }

  return { schoolId, slug, ownerRoleId };
}
