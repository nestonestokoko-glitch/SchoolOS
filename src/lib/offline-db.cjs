// SQLite adapter used only by the Android runtime. The web server continues to use MySQL.
const fs = require("node:fs");
const path = require("node:path");
const initSqlJs = require("sql.js");

function translate(sql) {
  return sql.replace(/\bFOR UPDATE\b/gi, "")
    .replace(/\bINSERT IGNORE\b/gi, "INSERT OR IGNORE")
    .replace(/\bNOW\(\)/gi, "CURRENT_TIMESTAMP")
    .replace(/GROUP_CONCAT\(([^()]+?)\s+SEPARATOR\s+('[^']*')\)/gi, "GROUP_CONCAT($1, $2)")
    .replace(/ON DUPLICATE KEY UPDATE/gi, "ON CONFLICT DO UPDATE SET")
    .replace(/\bVALUES\((\w+)\)/gi, "excluded.$1");
}

function mapError(error) {
  if (/UNIQUE constraint failed|PRIMARY KEY constraint failed/i.test(error.message)) error.code = "ER_DUP_ENTRY";
  return error;
}

async function createStore() {
  const SQL = await initSqlJs();
  const filename = process.env.SCHOOLOS_SQLITE_FILE;
  if (!filename) throw new Error("Local database path is missing.");
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new SQL.Database(fs.existsSync(filename) ? fs.readFileSync(filename) : undefined);
  db.run("PRAGMA foreign_keys = ON");
  function persist() {
    const bytes = db.export();
    db.run("PRAGMA foreign_keys = ON");
    const temporary = filename + ".tmp";
    fs.writeFileSync(temporary, Buffer.from(bytes), { mode: 0o600 });
    fs.renameSync(temporary, filename);
  }
  if (!fs.existsSync(filename)) {
    const schema = process.env.SCHOOLOS_SQLITE_SCHEMA || path.join(process.cwd(), "database", "offline-schema.sql");
    db.exec(fs.readFileSync(schema, "utf8"));
    persist();
  }
  let tail = Promise.resolve();
  function lock() {
    const previous = tail;
    let release;
    tail = new Promise(resolve => { release = resolve; });
    return previous.then(() => release);
  }
  function run(sql, params = []) {
    const statement = translate(sql);
    const values = params.map(v => v instanceof Date ? v.toISOString().slice(0, 19).replace("T", " ") : v == null ? null : v);
    try {
      if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(statement)) {
        const stmt = db.prepare(statement);
        try {
          stmt.bind(values);
          const rows = [];
          while (stmt.step()) rows.push(stmt.getAsObject());
          return [rows, []];
        } finally { stmt.free(); }
      }
      db.run(statement, values);
      return [{ affectedRows: db.getRowsModified(), insertId: 0 }, []];
    } catch (error) { throw mapError(error); }
  }
  return {
    async execute(sql, params) {
      const release = await lock();
      try {
        const result = run(sql, params);
        if (!/^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql)) persist();
        return result;
      } finally { release(); }
    },
    async transaction(fn) {
      const release = await lock();
      try {
        db.run("BEGIN IMMEDIATE");
        const result = await fn({ execute: async (sql, params) => run(sql, params) });
        db.run("COMMIT");
        persist();
        return result;
      } catch (error) {
        try { db.run("ROLLBACK"); } catch { /* commit may already have completed */ }
        throw error;
      } finally { release(); }
    },
  };
}

function getStore() {
  if (!globalThis.__schoolosOfflineStore) globalThis.__schoolosOfflineStore = createStore();
  return globalThis.__schoolosOfflineStore;
}
module.exports = { getStore, translate };
