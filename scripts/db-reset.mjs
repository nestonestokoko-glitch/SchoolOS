import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { spawnSync } from "node:child_process";

const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq > 0 && !(line.slice(0, eq).trim() in process.env)) {
      process.env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
}

const DB_NAME = process.env.DB_NAME || "schoolos";
const conn = await mysql.createConnection({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY_FILE
    ? fs.readFileSync(process.env.DB_SERVER_PUBLIC_KEY_FILE) : undefined,
});
await conn.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
await conn.end();
console.log(`Dropped database '${DB_NAME}'. Re-initializing...`);

const res = spawnSync(process.execPath, ["scripts/db-init.mjs"], { stdio: "inherit" });
process.exit(res.status ?? 0);
