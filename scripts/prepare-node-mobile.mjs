import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
const cache = path.join(process.env.LOCALAPPDATA || path.join(process.env.HOME, ".cache"), "SchoolOS", "build-cache");
const zip = path.join(cache, "nodejs-mobile-v18.20.4-android.zip");
const expected = "bd7321eaa1a7602fbe0bb87302df2d79d87835cf4363fbdd17c350dbb485c2af";
fs.mkdirSync(cache, { recursive: true });
if (!fs.existsSync(zip)) {
  const response = await fetch("https://github.com/nodejs-mobile/nodejs-mobile/releases/download/v18.20.4/nodejs-mobile-v18.20.4-android.zip");
  if (!response.ok) throw new Error(`Node Mobile download failed: ${response.status}`);
  fs.writeFileSync(zip, Buffer.from(await response.arrayBuffer()));
}
if (crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex") !== expected) throw new Error("Node Mobile archive checksum mismatch");
const dest = path.join(cache, "node-mobile-18");
if (!fs.existsSync(path.join(dest, "bin", "arm64-v8a", "libnode.so"))) {
  fs.mkdirSync(dest, { recursive: true });
  execFileSync("tar.exe", ["-xf", zip, "-C", dest, "bin"], { stdio: "inherit" });
}
console.log("Node Mobile runtime verified.");
