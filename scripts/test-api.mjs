// Quick live verification script (run while `npm run dev` or `npm run start` is running with MySQL active)
const BASE = process.env.BASE_URL || "http://localhost:3000";

async function req(path, opts = {}, cookie = "") {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(opts.headers || {}),
    },
  });
  const setCookie = res.headers.get("set-cookie")?.split(";")[0] || "";
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: setCookie };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`PASS: ${msg}`);
}

const health = await req("/api/v1/health");
assert(health.status === 200 && health.data.connected, "MySQL health check connected");

// Login as School 1 Owner
const ownerLogin = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "owner@svm.demo", password: "Demo@12345" }),
});
assert(ownerLogin.status === 200 && ownerLogin.cookie, "Owner login returns MySQL session cookie");

const dash = await req("/api/v1/dashboard", {}, ownerLogin.cookie);
assert(dash.status === 200 && dash.data.fees !== null, "Owner sees fee summary");

// Login as Teacher (must NOT receive school financial totals!)
const teacherLogin = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "teacher@svm.demo", password: "Demo@12345" }),
});
const tDash = await req("/api/v1/dashboard", {}, teacherLogin.cookie);
assert(tDash.status === 200 && tDash.data.fees === null, "Teacher cannot see school financial totals");
const tFees = await req("/api/v1/fees", {}, teacherLogin.cookie);
assert(tFees.status === 403, "Teacher blocked from /api/v1/fees");

// Login as School 2 Owner (must NOT see School 1 students!)
const s2Login = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "owner@nalanda.demo", password: "Demo@12345" }),
});
const s2Students = await req("/api/v1/students", {}, s2Login.cookie);
assert(
  s2Students.status === 200 && s2Students.data.students.every((s) => s.admission_no.startsWith("NPS-")),
  "Tenant isolation holds (School 2 sees only NPS-* students)"
);

// Login as Parent (sees linked children only)
const parentLogin = await req("/api/v1/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "parent@svm.demo", password: "Demo@12345" }),
});
const portal = await req("/api/v1/portal", {}, parentLogin.cookie);
assert(portal.status === 200 && portal.data.children.length === 2, "Parent sees both linked siblings");

console.log("\nAll SchoolOS live MySQL API checks passed!");
