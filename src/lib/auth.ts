import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { execute, query, queryOne } from "./db";
import { generateSessionToken, sha256 } from "./password";
import { newId } from "./format";
import { isDisabledDemoAccount } from "./demo";

export const SESSION_COOKIE = "schoolos_session";
const SESSION_DAYS = 14;

export interface SessionContext {
  sessionId: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  isSuperAdmin: boolean;
  schoolId: string | null;
  schoolName: string | null;
  schoolStatus: string | null;
  receiptPrefix: string;
  enabledModules: string[];
  roles: { code: string; name: string }[];
  permissions: string[];
}

export async function createSession(
  userId: string,
  schoolId: string | null,
  userAgent?: string | null
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await execute(
    `INSERT INTO sessions (id, user_id, school_id, token_hash, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [newId(), userId, schoolId, tokenHash, (userAgent || "").slice(0, 250), expiresAt]
  );
  return { token, expiresAt };
}

export function attachSessionCookie(res: NextResponse, token: string, expiresAt: Date): void {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    secure: process.env.SCHOOLOS_DEVICE_MODE !== "true" && (process.env.NODE_ENV === "production" || process.env.COOKIE_SECURE === "true"),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function deleteSessionByCookie(): Promise<void> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return;
  await execute("DELETE FROM sessions WHERE token_hash = ?", [sha256(raw)]);
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;

  const tokenHash = sha256(raw);
  const row = await queryOne<
    RowDataPacket & {
      session_id: string;
      user_id: string;
      full_name: string;
      email: string;
      phone: string | null;
      is_super_admin: number;
      is_active: number;
      school_id: string | null;
      school_name: string | null;
      school_status: string | null;
      receipt_prefix: string | null;
      enabled_modules: string | string[] | null;
    }
  >(
    `SELECT s.id AS session_id, u.id AS user_id, u.full_name, u.email, u.phone,
            u.is_super_admin, u.is_active,
            s.school_id, sc.name AS school_name, sc.status AS school_status,
            sc.receipt_prefix, sc.enabled_modules
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     LEFT JOIN schools sc ON sc.id = s.school_id
     WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.is_active = 1
     LIMIT 1`,
    [tokenHash]
  );

  if (!row || isDisabledDemoAccount(row.email)) return null;

  let enabledModules: string[] = [];
  if (row.enabled_modules) {
    if (Array.isArray(row.enabled_modules)) {
      enabledModules = row.enabled_modules;
    } else {
      try {
        enabledModules = JSON.parse(row.enabled_modules);
      } catch {
        enabledModules = [];
      }
    }
  }

  let roles: { code: string; name: string }[] = [];
  let permissions: string[] = [];

  if (row.school_id) {
    const roleRows = await query<RowDataPacket & { code: string; name: string }>(
      `SELECT r.code, r.name
       FROM school_memberships sm
       INNER JOIN membership_roles mr ON mr.membership_id = sm.id
       INNER JOIN roles r ON r.id = mr.role_id
       WHERE sm.school_id = ? AND sm.user_id = ? AND sm.status = 'active'`,
      [row.school_id, row.user_id]
    );
    roles = roleRows.map((r) => ({ code: r.code, name: r.name }));

    const permRows = await query<RowDataPacket & { code: string }>(
      `SELECT DISTINCT p.code
       FROM school_memberships sm
       INNER JOIN membership_roles mr ON mr.membership_id = sm.id
       INNER JOIN role_permissions rp ON rp.role_id = mr.role_id
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE sm.school_id = ? AND sm.user_id = ? AND sm.status = 'active'`,
      [row.school_id, row.user_id]
    );
    permissions = permRows.map((p) => p.code);
  }

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    isSuperAdmin: Boolean(row.is_super_admin),
    schoolId: row.school_id,
    schoolName: row.school_name,
    schoolStatus: row.school_status,
    receiptPrefix: row.receipt_prefix || "RCP",
    enabledModules,
    roles,
    permissions,
  };
}

export function hasPerm(ctx: SessionContext, code: string): boolean {
  if (ctx.isSuperAdmin && ctx.schoolId) return true;
  return ctx.permissions.includes(code);
}

export async function requireApiAuth(): Promise<
  { ctx: SessionContext; error?: never } | { ctx?: never; error: NextResponse }
> {
  const ctx = await getSessionContext();
  if (!ctx) {
    return { error: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }
  return { ctx };
}

export async function requireSchoolPerm(code: string): Promise<
  { ctx: SessionContext; schoolId: string; error?: never } | { ctx?: never; schoolId?: never; error: NextResponse }
> {
  const auth = await requireApiAuth();
  if (auth.error) return { error: auth.error };
  const ctx = auth.ctx;
  if (!ctx.schoolId) {
    return { error: NextResponse.json({ error: "Select a school workspace first." }, { status: 403 }) };
  }
  if (ctx.schoolStatus === "suspended" && !ctx.isSuperAdmin) {
    return { error: NextResponse.json({ error: "This school workspace is currently suspended." }, { status: 403 }) };
  }
  if (!hasPerm(ctx, code)) {
    return { error: NextResponse.json({ error: `Permission denied: ${code}` }, { status: 403 }) };
  }
  return { ctx, schoolId: ctx.schoolId };
}

export async function requireSuperAdmin(): Promise<
  { ctx: SessionContext; error?: never } | { ctx?: never; error: NextResponse }
> {
  const auth = await requireApiAuth();
  if (auth.error) return { error: auth.error };
  if (!auth.ctx.isSuperAdmin) {
    return { error: NextResponse.json({ error: "Super admin access required." }, { status: 403 }) };
  }
  return { ctx: auth.ctx };
}

export async function logAudit(params: {
  schoolId: string | null;
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_logs (id, school_id, user_id, action, entity_type, entity_id, summary, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        params.schoolId,
        params.userId,
        params.action,
        params.entityType,
        params.entityId ?? null,
        params.summary.slice(0, 250),
        params.metadata ? JSON.stringify(params.metadata) : null,
      ]
    );
  } catch {
    // Non-blocking audit logging
  }
}

export function apiError(err: unknown, fallback = "Something went wrong."): NextResponse {
  const message = err instanceof Error ? err.message : fallback;
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: string }).code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "A record with this value already exists." }, { status: 409 });
    }
    if (code === "ECONNREFUSED" || code === "ER_ACCESS_DENIED_ERROR" || code === "ER_BAD_DB_ERROR") {
      return NextResponse.json(
        { error: "MySQL database is not connected. Run `npm run db:init` after starting MySQL." },
        { status: 503 }
      );
    }
  }
  console.error("[SchoolOS API]", err);
  return NextResponse.json({ error: message || fallback }, { status: 500 });
}
