import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { readFileSync } from "node:fs";
import { getStore } from "./offline-db.cjs";

const isOffline = () => process.env.DB_DRIVER === "sqlite";

declare global {
  // eslint-disable-next-line no-var
  var __schoolosMysqlPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!global.__schoolosMysqlPool) {
    global.__schoolosMysqlPool = mysql.createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY_FILE
        ? readFileSync(process.env.DB_SERVER_PUBLIC_KEY_FILE)
        : undefined,
      database: process.env.DB_NAME || "schoolos",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
      timezone: "Z",
      decimalNumbers: true,
    });
  }
  return global.__schoolosMysqlPool;
}

export async function query<T extends RowDataPacket = RowDataPacket>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  if (isOffline()) return (await (await getStore()).execute(sql, params))[0] as T[];
  const [rows] = await getPool().execute<T[]>(sql, params as never[]);
  return rows;
}

export async function queryOne<T extends RowDataPacket = RowDataPacket>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<ResultSetHeader> {
  if (isOffline()) return (await (await getStore()).execute(sql, params))[0] as ResultSetHeader;
  const [result] = await getPool().execute<ResultSetHeader>(sql, params as never[]);
  return result;
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  if (isOffline()) return (await getStore()).transaction(conn => fn(conn as unknown as PoolConnection));
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const res = await fn(conn);
    await conn.commit();
    return res;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function checkDbHealth(): Promise<{
  connected: boolean;
  database: string;
  host: string;
  port: number;
  version?: string;
  tableCount?: number;
  error?: string;
}> {
  if (isOffline()) {
    try {
      const row = await queryOne<RowDataPacket>("SELECT COUNT(*) AS total FROM sqlite_master WHERE type = 'table'");
      return { connected: true, database: "SchoolOS device storage", host: "127.0.0.1", port: 0, version: "SQLite", tableCount: Number(row?.total || 0) };
    } catch (error) {
      return { connected: false, database: "SchoolOS device storage", host: "127.0.0.1", port: 0, error: error instanceof Error ? error.message : "Local storage unavailable" };
    }
  }
  const database = process.env.DB_NAME || "schoolos";
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = Number(process.env.DB_PORT || 3306);
  try {
    const ver = await queryOne<RowDataPacket & { version: string }>("SELECT VERSION() AS version");
    const cnt = await queryOne<RowDataPacket & { total: number }>(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = ?",
      [database]
    );
    return {
      connected: true,
      database,
      host,
      port,
      version: ver?.version,
      tableCount: Number(cnt?.total ?? 0),
    };
  } catch (err) {
    return {
      connected: false,
      database,
      host,
      port,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}
