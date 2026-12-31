import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import mysql from "mysql2/promise";

// A user-owned Windows instance. Its data and administrative credentials stay
// outside the repository. The application connects using its own account.
if (process.platform !== "win32") throw new Error("This helper is for Windows.");
const home = path.join(process.env.LOCALAPPDATA, "SchoolOS", "mysql-8.4");
const base = process.env.MYSQL_BASEDIR || "C:\\Program Files\\MySQL\\MySQL Server 8.4";
const server = path.join(base, "bin", "mysqld.exe");
const config = path.join(home, "my.ini");
const data = path.join(home, "data");
const secretsFile = path.join(home, "credentials.json");
const envFile = path.resolve(".env");
const action = process.argv[2] || "status";
const password = () => crypto.randomBytes(32).toString("hex");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const iniPath = p => p.replaceAll("\\", "/");
const quotePS = s => "'" + s.replaceAll("'", "''") + "'";

function ownsServer() {
  const pidFile = path.join(home, "mysqld.pid");
  if (!fs.existsSync(pidFile)) return false;
  const pid = Number(fs.readFileSync(pidFile, "utf8").trim());
  if (!Number.isSafeInteger(pid) || pid < 1) return false;
  try {
    const line = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      `(Get-CimInstance Win32_Process -Filter 'ProcessId = ${pid}').CommandLine`], { windowsHide: true, encoding: "utf8" });
    return line.toLowerCase().includes(config.toLowerCase()) && line.toLowerCase().includes("mysqld.exe");
  } catch { return false; }
}

async function connect(user, secret, database) {
  const keyFile = path.join(data, "public_key.pem");
  return mysql.createConnection({ host: "127.0.0.1", port: 3306, user,
    password: secret, database, connectTimeout: 1500,
    serverPublicKey: fs.existsSync(keyFile) ? fs.readFileSync(keyFile) : undefined });
}

async function main() {
  if (!["start", "stop", "status"].includes(action)) throw new Error("Use start, stop, or status.");
  if (!fs.existsSync(server)) throw new Error(`MySQL server not found at ${server}. Set MYSQL_BASEDIR to its installation directory.`);
  if (action !== "start" && !fs.existsSync(secretsFile)) throw new Error("Local instance has not been initialized.");
  if (action === "start") {
    fs.mkdirSync(home, { recursive: true });
    if (!fs.existsSync(secretsFile)) {
      if (fs.existsSync(data)) throw new Error("Data directory exists without credentials. Refusing to initialize it.");
      fs.writeFileSync(secretsFile, JSON.stringify({ root: password(), app: password() }), { flag: "wx" });
    }
    if (!fs.existsSync(config)) {
      fs.writeFileSync(config, `[mysqld]\nbasedir=${iniPath(base)}\ndatadir=${iniPath(data)}\nport=3306\nbind-address=127.0.0.1\nmysqlx=0\nskip-log-bin\npid-file=${iniPath(path.join(home, "mysqld.pid"))}\nlog-error=${iniPath(path.join(home, "mysql-error.log"))}\n`);
    }
    if (!fs.existsSync(path.join(data, "mysql"))) {
      if (fs.existsSync(data) && fs.readdirSync(data).length) throw new Error("Data directory is not empty. Refusing to initialize it.");
      execFileSync(server, [`--defaults-file=${config}`, "--initialize-insecure"], { windowsHide: true, stdio: "pipe" });
    }
  }
  const secrets = JSON.parse(fs.readFileSync(secretsFile, "utf8"));
  let root;
  try { root = await connect("root", secrets.root); } catch (err) {
    if (err.code === "ER_ACCESS_DENIED_ERROR" && action === "start" && ownsServer()) {
      // Only the freshly initialized instance has an empty root password.
      root = await connect("root", "");
      await root.query("ALTER USER CURRENT_USER() IDENTIFIED BY ?", [secrets.root]);
    } else if (err.code === "ECONNREFUSED" && action === "start") {
      const args = `--defaults-file="${config}"`;
      const command = `Start-Process -FilePath ${quotePS(server)} -ArgumentList ${quotePS(args)} -WindowStyle Hidden`;
      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { windowsHide: true });
      for (let i = 0; i < 60; i++) {
        await sleep(500);
        try { root = await connect("root", secrets.root); break; } catch (retry) {
          if (retry.code === "ER_ACCESS_DENIED_ERROR" && ownsServer()) {
            root = await connect("root", "");
            await root.query("ALTER USER CURRENT_USER() IDENTIFIED BY ?", [secrets.root]);
            break;
          }
          if (retry.code !== "ECONNREFUSED") throw retry;
        }
      }
      if (!root) throw new Error(`MySQL did not start. See ${path.join(home, "mysql-error.log")}.`);
    } else throw err;
  }
  try {
    if (action === "stop") {
      await root.query("SHUTDOWN");
      console.log("SchoolOS MySQL stopped.");
      return;
    }
    if (action === "start") {
      await root.query("CREATE DATABASE IF NOT EXISTS `schoolos` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
      await root.query("CREATE USER IF NOT EXISTS 'schoolos_app'@'127.0.0.1' IDENTIFIED BY ?", [secrets.app]);
      await root.query("GRANT ALL PRIVILEGES ON `schoolos`.* TO 'schoolos_app'@'127.0.0.1'");
      if (!fs.existsSync(envFile)) throw new Error("Project .env is missing.");
      let env = fs.readFileSync(envFile, "utf8");
      for (const [key, value] of Object.entries({ DB_HOST: "127.0.0.1", DB_PORT: "3306", DB_USER: "schoolos_app", DB_PASSWORD: secrets.app, DB_NAME: "schoolos", DB_SERVER_PUBLIC_KEY_FILE: path.join(data, "public_key.pem") })) {
        const re = new RegExp(`^${key}=.*$`, "m");
        env = re.test(env) ? env.replace(re, `${key}=${value}`) : env + `\n${key}=${value}\n`;
      }
      fs.writeFileSync(envFile, env);
    }
  } finally { await root.end().catch(() => {}); }
  const app = await connect("schoolos_app", secrets.app, "schoolos");
  try {
    const [rows] = await app.query("SELECT DATABASE() AS database_name, VERSION() AS version");
    console.log(`Connected to ${rows[0].database_name} on MySQL ${rows[0].version}.`);
  } finally { await app.end(); }
}

main().catch(err => { console.error(err.code || "MySQL setup error", err.message); process.exitCode = 1; });
