import { PoolConnection, RowDataPacket } from "mysql2/promise";
import { queryOne } from "./db";
import { newId } from "./format";

export async function findSectionByName(
  schoolId: string,
  classId: string,
  sectionName: string
): Promise<{ id: string; name: string } | null> {
  const trimmed = sectionName.trim();
  if (!trimmed || !classId) return null;
  const row = await queryOne<RowDataPacket & { id: string; name: string }>(
    `SELECT id, name FROM sections WHERE school_id = ? AND class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
    [schoolId, classId, trimmed]
  );
  return row ? { id: String(row.id), name: String(row.name) } : null;
}

export async function findOrCreateSection(
  conn: PoolConnection,
  params: { schoolId: string; classId: string; sectionName: string }
): Promise<string> {
  const trimmed = params.sectionName.trim();
  const [existing] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM sections WHERE school_id = ? AND class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
    [params.schoolId, params.classId, trimmed]
  );
  if (existing[0]?.id) return String(existing[0].id);

  const id = newId();
  try {
    await conn.execute(
      `INSERT INTO sections (id, school_id, class_id, name) VALUES (?, ?, ?, ?)`,
      [id, params.schoolId, params.classId, trimmed]
    );
    return id;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      const [retry] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM sections WHERE school_id = ? AND class_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
        [params.schoolId, params.classId, trimmed]
      );
      if (retry[0]?.id) return String(retry[0].id);
    }
    throw err;
  }
}

export async function verifyClassInSchool(
  schoolId: string,
  classId: string
): Promise<boolean> {
  const row = await queryOne<RowDataPacket>(
    `SELECT id FROM classes WHERE id = ? AND school_id = ? LIMIT 1`,
    [classId, schoolId]
  );
  return Boolean(row);
}

export async function findClassByName(
  schoolId: string,
  className: string
): Promise<{ id: string; name: string } | null> {
  const trimmed = className.trim();
  if (!trimmed) return null;
  const row = await queryOne<RowDataPacket & { id: string; name: string }>(
    `SELECT id, name FROM classes WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
    [schoolId, trimmed]
  );
  return row ? { id: String(row.id), name: String(row.name) } : null;
}

export async function findOrCreateClass(
  conn: PoolConnection,
  params: { schoolId: string; className: string }
): Promise<string> {
  const trimmed = params.className.trim();
  const [existing] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM classes WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
    [params.schoolId, trimmed]
  );
  if (existing[0]?.id) return String(existing[0].id);

  const id = newId();
  try {
    await conn.execute(
      `INSERT INTO classes (id, school_id, name, sort_order) VALUES (?, ?, ?, 50)`,
      [id, params.schoolId, trimmed]
    );
    return id;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      const [retry] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM classes WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
        [params.schoolId, trimmed]
      );
      if (retry[0]?.id) return String(retry[0].id);
    }
    throw err;
  }
}

export async function findSubjectByName(
  schoolId: string,
  subjectName: string
): Promise<{ id: string; name: string } | null> {
  const trimmed = subjectName.trim();
  if (!trimmed) return null;
  const row = await queryOne<RowDataPacket & { id: string; name: string }>(
    `SELECT id, name FROM subjects WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
    [schoolId, trimmed]
  );
  return row ? { id: String(row.id), name: String(row.name) } : null;
}

export async function findOrCreateSubject(
  conn: PoolConnection,
  params: { schoolId: string; subjectName: string }
): Promise<string> {
  const trimmed = params.subjectName.trim();
  const [existing] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM subjects WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
    [params.schoolId, trimmed]
  );
  if (existing[0]?.id) return String(existing[0].id);

  const id = newId();
  try {
    await conn.execute(
      `INSERT INTO subjects (id, school_id, name) VALUES (?, ?, ?)`,
      [id, params.schoolId, trimmed]
    );
    return id;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      const [retry] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM subjects WHERE school_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`,
        [params.schoolId, trimmed]
      );
      if (retry[0]?.id) return String(retry[0].id);
    }
    throw err;
  }
}
