// Wrap the standalone Next server so only this app's WebView can access it.
const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const token = process.env.SCHOOLOS_DEVICE_TOKEN || "";
const host = `127.0.0.1:${process.env.PORT}`;
if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Missing device session token");
function matches(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) return false;
  return crypto.timingSafeEqual(Buffer.from(value), Buffer.from(token));
}
const createServer = http.createServer;
http.createServer = function (...args) {
  const index = args.findIndex(arg => typeof arg === "function");
  if (index >= 0) {
    const handler = args[index];
    args[index] = function (req, res) {
      res.setHeader("Referrer-Policy", "no-referrer");
      if (req.headers.host !== host) { res.writeHead(403).end(); return; }
      const url = new URL(req.url, `http://${host}`);
      if (url.pathname === "/__ready" && req.method === "GET") { res.writeHead(204).end(); return; }
      if (url.pathname === "/__open" && req.method === "GET" && matches(url.searchParams.get("token"))) {
        res.writeHead(303, { "Set-Cookie": `schoolos_device=${token}; HttpOnly; SameSite=Strict; Path=/`, Location: "/", "Cache-Control": "no-store" }).end();
        return;
      }
      const cookie = (req.headers.cookie || "").split(";").map(s => s.trim()).find(s => s.startsWith("schoolos_device="));
      if (!matches(cookie?.slice("schoolos_device=".length)) ||
          (req.headers.origin && req.headers.origin !== `http://${host}`) ||
          ["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])) {
        res.writeHead(403).end(); return;
      }
      return handler.call(this, req, res);
    };
  }
  return createServer.apply(this, args);
};
process.on("uncaughtExceptionMonitor", error => {
  try { fs.appendFileSync(path.join(process.env.HOME, "startup-errors.log"), String(error.stack || error) + "\n"); } catch { }
});
require("./server.js");
