import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const root = process.cwd();
const staging = path.join(root, ".offline-build", "runtime");
const source = path.join(root, ".next-offline", "standalone");
if (!fs.existsSync(path.join(source, "server.js"))) throw new Error("Build the standalone server first.");
fs.mkdirSync(path.dirname(staging), { recursive: true });
fs.rmSync(staging, { recursive: true, force: true });
fs.cpSync(source, staging, { recursive: true, filter: file => !path.basename(file).startsWith(".env") && !file.endsWith(".node") && !/[/\\]@next[/\\]swc-(win32|darwin|linux)/.test(file) });
fs.cpSync(path.join(root, ".next-offline", "static"), path.join(staging, ".next-offline", "static"), { recursive: true });
fs.cpSync(path.join(root, "public"), path.join(staging, "public"), { recursive: true });
fs.mkdirSync(path.join(staging, "database"), { recursive: true });
fs.copyFileSync("database/offline-schema.sql", path.join(staging, "database", "offline-schema.sql"));
fs.copyFileSync("scripts/android-runtime.cjs", path.join(staging, "launcher.cjs"));
const defaultRuntimeVersion = () => {
  const iso = new Date().toISOString();
  return iso.slice(0, 4) + iso.slice(5, 7) + iso.slice(8, 10) + iso.slice(11, 13) + iso.slice(14, 16) + iso.slice(17, 19);
};
const runtimeVersion = (process.env.SCHOOLOS_RUNTIME_VERSION || defaultRuntimeVersion()).trim();
if (!/^\d{1,18}$/.test(runtimeVersion)) throw new Error("SCHOOLOS_RUNTIME_VERSION must be a positive integer.");
fs.writeFileSync(path.join(staging, "runtime-version.txt"), runtimeVersion + "\n");
// sql.js loads its WebAssembly file at runtime. Include the complete package explicitly.
fs.cpSync(path.join(root, "node_modules", "sql.js"), path.join(staging, "node_modules", "sql.js"), { recursive: true });
for (const relative of [
  "next/dist/compiled/zod-validation-error/index.js",
  "next/dist/compiled/@edge-runtime/primitives/url.js.text.js",
  "next/dist/compiled/edge-runtime/index.js",
]) {
  const target = path.join(staging, "node_modules", relative);
  let source = fs.readFileSync(target, "utf8");
  for (const property of ["ID_Start", "ID_Continue"]) {
    while (source.includes(property)) {
      const position = source.indexOf(property);
      const start = source.lastIndexOf("/", position);
      const end = source.indexOf("/u", position) + 2;
      if (start < 0 || end < 2) throw new Error(`Cannot patch ${property} in ${relative}`);
      const replacement = property === "ID_Start" ? "/^[$A-Za-z_]/" : "/^[$0-9A-Za-z_]/";
      source = source.slice(0, start) + replacement + source.slice(end);
    }
  }
  fs.writeFileSync(target, source);
}
const assets = path.join(root, "android", "app", "src", "main", "assets");
fs.mkdirSync(assets, { recursive: true });
const zip = path.join(assets, "schoolos-runtime.zip");
fs.rmSync(zip, { force: true });
const result = spawnSync(process.platform === "win32" ? "tar.exe" : "zip", process.platform === "win32"
  ? ["-a", "-cf", zip, "-C", staging, "."] : ["-qr", zip, "."],
  { cwd: process.platform === "win32" ? root : staging, stdio: "inherit" });
if (result.status !== 0) throw new Error("Runtime archive creation failed.");
console.log(`Created Android runtime archive v${runtimeVersion} (${Math.round(fs.statSync(zip).size / 1024 / 1024)} MB).`);
