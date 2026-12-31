const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.QA_BASE_URL || "http://localhost:3001";
const suffix = String(Date.now());
const studentName = "Anika Test " + suffix;
const homeworkTitle = "QA fractions " + suffix;
const invoiceLabel = "QA tuition " + suffix;
const testDate = new Date(Date.UTC(2030, 0, 1) + (Number(suffix) % 10000) * 86400000).toISOString().slice(0, 10);

(async () => {
  const target = new URL(base);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(target.hostname), "Use a loopback QA server.");
  assert.equal(process.env.ALLOW_QA_MUTATIONS, "1", "Set ALLOW_QA_MUTATIONS=1 to run destructive QA workflows.");
  const healthResponse = await fetch(base + "/api/v1/health");
  const health = await healthResponse.json();
  assert.ok(healthResponse.ok && health.connected && /^schoolosqa[0-9a-f]{16}$/.test(health.database), "Use a connected, isolated schoolosqa database.");
  const channel = process.env.PLAYWRIGHT_CHANNEL || (process.platform === "win32" ? "msedge" : undefined);
  const browser = await chromium.launch({ channel, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  let studentId, sectionId, classId;
  const results = [];
  async function test(name, fn) {
    try { await fn(); results.push([name, "PASS"]); console.log("PASS", name); }
    catch (e) { results.push([name, "FAIL: " + e.message.slice(0, 350)]); console.log("FAIL", name, e.message.slice(0, 200)); }
  }
  async function goto(route) { await page.goto(base + route); }
  async function postClick(button, path) {
    const response = page.waitForResponse(r => r.url().includes("/api/v1/" + path) && r.request().method() === "POST", { timeout: 15000 });
    await button.click();
    const r = await response;
    const body = await r.json();
    assert.ok(r.ok(), r.status() + " " + JSON.stringify(body));
    return body;
  }
  await test("Login form", async () => {
    await goto("/login");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard");
    assert.match(await page.locator("h1").innerText(), /Rajesh/);
  });
  await test("Student form handles classes without sections and refreshes options", async () => {
    const created = await context.request.post(base + "/api/v1/academics", {
      data: { action: "create_class", name: "QA Empty " + suffix, sortOrder: 99 },
    });
    assert.ok(created.ok());
    const { id } = await created.json();
    await goto("/students?create=1");
    const d = page.getByRole("dialog", { name: "Add New Student" });
    await d.locator("#student-class").selectOption(id);
    assert.equal(await d.locator("#student-section").isDisabled(), true);
    assert.equal(await d.getByRole("button", { name: "Save student" }).isDisabled(), true);
    await d.getByText("Add a section in Academics before saving.").waitFor();
    const section = await context.request.post(base + "/api/v1/academics", {
      data: { action: "create_section", classId: id, name: "B" },
    });
    assert.ok(section.ok());
    await d.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Add student" }).first().click();
    await d.locator("#student-section").selectOption({ label: "B" });
    assert.equal(await d.getByRole("button", { name: "Save student" }).isEnabled(), true);
    await d.getByRole("button", { name: "Cancel" }).click();
  });
  await test("Student name, date, class and section", async () => {
    await goto("/students?create=1");
    const d = page.getByRole("dialog", { name: "Add New Student" });
    await d.waitFor();
    await d.getByPlaceholder("SVM-2026-015").fill("QA-" + suffix);
    await d.getByPlaceholder("Student full name").fill(studentName);
    const selects = d.locator("select");
    const options = await (await context.request.get(base + "/api/v1/students/options")).json();
    const otherClass = options.classes.find(c => c.name !== "Class 6" && options.sections.some(s => s.class_id === c.id));
    assert.ok(otherClass, "A second class with sections is required");
    await selects.nth(0).selectOption(otherClass.id);
    const otherSection = options.sections.find(s => s.class_id === otherClass.id);
    await selects.nth(1).selectOption(otherSection.id);
    await selects.nth(0).selectOption({ label: "Class 6" });
    assert.equal(await selects.nth(1).inputValue(), "", "Changing class must clear the previous section");
    await selects.nth(1).selectOption({ label: "A" });
    classId = await selects.nth(0).inputValue(); sectionId = await selects.nth(1).inputValue();
    assert.ok(options.sections.some(s => s.id === sectionId && s.class_id === classId));
    const mismatch = await context.request.post(base + "/api/v1/students", {
      data: { admissionNo: "QA-invalid-" + suffix, fullName: studentName, classId, sectionId: otherSection.id,
        guardianName: "Riya Test", guardianPhone: "9876543210" },
    });
    assert.equal(mismatch.status(), 400, "The server must reject a section from another class");
    await d.locator('input[type="date"]').fill("2014-05-12");
    await d.getByPlaceholder("Parent / guardian name").fill("Riya Test");
    await d.getByPlaceholder("10-digit mobile").fill("9876543210");
    await selects.nth(2).selectOption({ label: "Mother" });
    const body = await postClick(d.getByRole("button", { name: "Save student" }), "students");
    studentId = body.id;
    await page.getByPlaceholder(/Search by name/).fill(studentName);
    await page.getByText(studentName, { exact: true }).waitFor();
    const rows = await (await context.request.get(base + "/api/v1/students?q=" + encodeURIComponent(studentName))).json();
    assert.equal(rows.students[0].class_id, classId);
    assert.equal(rows.students[0].section_id, sectionId);
    assert.match(rows.students[0].dob, /^2014-05-12/);
    assert.equal(rows.students[0].relationship, "Mother");
  });
  await test("Attendance date, section and status", async () => {
    assert.ok(studentId);
    await goto("/attendance");
    await page.locator("select").first().selectOption(sectionId);
    await page.locator('input[type="date"]').fill(testDate);
    const row = page.locator("div").filter({ has: page.getByText(studentName, { exact: true }) }).filter({ has: page.getByRole("button", { name: "absent", exact: true }) }).last();
    await row.getByRole("button", { name: "absent", exact: true }).click();
    await postClick(page.getByRole("button", { name: "Submit Attendance" }), "attendance");
    const d = await (await context.request.get(base + "/api/v1/attendance?date=" + testDate + "&sectionId=" + sectionId)).json();
    assert.equal(d.students.find(s => s.id === studentId).attendance_status, "absent");
    const summary = await (await context.request.get(base + "/api/v1/attendance?mode=summary&month=2027-01&sectionId=" + sectionId)).json();
    assert.equal(Number(summary.summary.find(s => s.student_id === studentId).marked_days), 0, "January must exclude February attendance");
  });
  await test("Invalid dates and cross-school attendance are rejected", async () => {
    const invalid = await context.request.post(base + "/api/v1/attendance", {
      data: { sectionId, date: "2027-02-30", records: [{ studentId, status: "present" }] },
    });
    assert.equal(invalid.status(), 400);
    const other = await browser.newContext();
    try {
      const login = await other.request.post(base + "/api/v1/auth/login", {
        data: { email: "owner@nalanda.demo", password: "Demo@12345" },
      });
      assert.ok(login.ok());
      const students = await (await other.request.get(base + "/api/v1/students")).json();
      assert.ok(students.students.length);
      const crossSchool = await context.request.post(base + "/api/v1/attendance", {
        data: { sectionId, date: testDate, records: [{ studentId: students.students[0].id, status: "present" }] },
      });
      assert.equal(crossSchool.status(), 400);
    } finally { await other.close(); }
  });
  await test("Homework selection and due date", async () => {
    await goto("/homework");
    await page.getByRole("button", { name: "Assign homework" }).click();
    const d = page.getByRole("dialog", { name: "Assign Homework" });
    await d.locator("select").nth(0).selectOption(sectionId);
    await d.locator("select").nth(1).selectOption({ label: "Mathematics" });
    await d.getByPlaceholder("Homework title").fill(homeworkTitle);
    await d.locator("textarea").fill("Solve questions one through five.");
    await d.locator('input[type="date"]').fill("2027-02-10");
    await postClick(d.getByRole("button", { name: "Post homework" }), "homework");
    await page.getByText(homeworkTitle, { exact: true }).waitFor();
    const data = await (await context.request.get(base + "/api/v1/homework")).json();
    assert.match(data.items.find(x => x.title === homeworkTitle).due_date, /^2027-02-10/);
  });
  await test("Fee invoice student selection and due date", async () => {
    await goto("/fees");
    await page.getByRole("button", { name: "Generate invoices" }).click();
    const d = page.getByRole("dialog", { name: "Generate Fee Invoices" });
    await d.getByRole("button", { name: "Single student" }).click();
    await d.locator("select").selectOption(studentId);
    await d.getByPlaceholder("Billing label").fill(invoiceLabel);
    await d.locator('input[type="date"]').fill("2027-02-15");
    await postClick(d.getByRole("button", { name: "Create invoices" }), "fees/actions");
    await page.getByText(invoiceLabel, { exact: true }).waitFor();
    const data = await (await context.request.get(base + "/api/v1/fees")).json();
    const inv = data.invoices.find(x => x.billing_label === invoiceLabel);
    assert.equal(inv.student_name, studentName);
    assert.match(inv.due_date, /^2027-02-15/);
  });
  await test("Timetable subject and teacher selection", async () => {
    await goto("/timetable");
    await page.locator("select").first().selectOption(sectionId);
    const slot = page.getByRole("button", { name: "Add period slot" }).first();
    await page.waitForFunction(() => !!document.querySelector('tbody tr td button[aria-label="Add period slot"]'));
    const position = await page.evaluate(() => {
      const el = document.querySelector('tbody tr td button[aria-label="Add period slot"]');
      return { day: el.closest("tr").rowIndex, period: el.closest("td").cellIndex - 1 };
    });
    const schedule = await (await context.request.get(base + "/api/v1/timetable")).json();
    const period = schedule.periods[position.period].id;
    const teacher = schedule.staff.find(s => !schedule.entries.some(e =>
      e.day_of_week === position.day && e.period_id === period && e.staff_id === s.id && e.section_id !== sectionId));
    assert.ok(teacher, "A free teacher is required for this test slot");
    await slot.click();
    const d = page.getByRole("dialog");
    await d.locator("select").nth(0).selectOption({ label: "Science" });
    await d.locator("select").nth(1).selectOption(teacher.id);
    await d.getByPlaceholder(/Room number/).fill("QA-" + suffix);
    await postClick(d.getByRole("button", { name: "Save slot" }), "timetable");
    const data = await (await context.request.get(base + "/api/v1/timetable?sectionId=" + sectionId)).json();
    assert.ok(data.entries.some(x => x.room_no === "QA-" + suffix && x.subject_name === "Science"));
  });
  await test("Fee receipt amount and date", async () => {
    await goto("/fees");
    const row = page.getByRole("row").filter({ hasText: invoiceLabel });
    await row.getByRole("button", { name: "Record receipt" }).click();
    const d = page.getByRole("dialog");
    await d.locator('input[type="number"]').fill("500");
    await d.locator('input[type="date"]').fill("2027-02-11");
    const receipt = await postClick(d.getByRole("button", { name: "Save receipt" }), "fees/payments");
    assert.ok(receipt.receiptNo);
    const data = await (await context.request.get(base + "/api/v1/fees")).json();
    const payment = data.payments.find(x => x.receipt_no === receipt.receiptNo);
    assert.equal(Number(payment.amount_paise), 50000);
    assert.match(payment.paid_on, /^2027-02-11/);
  });
  await test("Academic calendar date and holiday blocking", async () => {
    await goto("/academics");
    await page.getByRole("button", { name: "Holidays & Calendar" }).click();
    const form = page.locator("form").filter({ has: page.getByPlaceholder(/Chhath Puja/) });
    await form.locator('input[type="date"]').fill(testDate);
    await form.getByPlaceholder(/Chhath Puja/).fill("QA holiday " + suffix);
    await postClick(form.getByRole("button", { name: /Save|Add/i }), "academics");
    const res = await context.request.post(base + "/api/v1/attendance", {
      data: { sectionId, date: testDate, records: [{ studentId, status: "present" }] },
    });
    assert.equal(res.status(), 400);
  });
  await test("Exam date, subjects and marks", async () => {
    await goto("/exams");
    await page.getByRole("button", { name: "New exam" }).click();
    const d = page.getByRole("dialog", { name: "Create Examination" });
    await d.getByPlaceholder(/Half-Yearly Exam/).fill("QA exam " + suffix);
    await d.locator("select").first().selectOption(classId);
    await d.locator('input[type="date"]').fill("2027-03-20");
    await d.getByRole("button", { name: "Mathematics" }).click();
    const exam = await postClick(d.getByRole("button", { name: "Create exam" }), "exams");
    await page.getByRole("button", { name: "Enter Marks" }).click();
    const row = page.locator("div").filter({ has: page.getByText(studentName, { exact: true }) }).filter({ has: page.locator('input[type="number"]') }).last();
    await row.locator('input[type="number"]').fill("82");
    await postClick(page.getByRole("button", { name: "Save marks" }), "exams");
    const data = await (await context.request.get(base + "/api/v1/exams?examId=" + exam.id)).json();
    assert.equal(Number(data.detail.marks.find(x => x.student_id === studentId).marks_obtained), 82);
  });
  await test("Class notice selection and visibility", async () => {
    await goto("/notices");
    await page.getByRole("button", { name: "Publish notice" }).click();
    const d = page.getByRole("dialog", { name: "Publish Announcement" });
    await d.getByPlaceholder("Notice title").fill("QA class notice " + suffix);
    await d.getByLabel("Notice audience").selectOption("class");
    await d.getByLabel("Target class").selectOption(classId);
    await d.locator("textarea").fill("A notice for this class only.");
    await postClick(d.getByRole("button", { name: "Publish notice" }), "notices");
    const parent = await browser.newContext();
    await parent.request.post(base + "/api/v1/auth/login", { data: { email: "parent@svm.demo", password: "Demo@12345" } });
    const portal = await (await parent.request.get(base + "/api/v1/portal")).json();
    assert.ok(portal.notices.some(n => n.title === "QA class notice " + suffix));
    await parent.close();
  });
  await test("Staff name, joining date and role", async () => {
    await goto("/staff");
    await page.getByRole("button", { name: "Add staff member" }).click();
    const d = page.getByRole("dialog", { name: "Add Staff Member" });
    await d.getByPlaceholder("Full name *").fill("QA Teacher " + suffix);
    await d.getByPlaceholder("Designation *").fill("Teacher");
    await d.getByPlaceholder("Email", { exact: true }).fill("teacher-" + suffix + "@example.test");
    await d.getByLabel("Joining date").fill("2027-01-15");
    await d.getByLabel("Staff role").selectOption("teacher");
    await d.getByPlaceholder(/Initial password/).fill("QaTest12345!");
    await postClick(d.getByRole("button", { name: "Save staff" }), "staff");
    const data = await (await context.request.get(base + "/api/v1/staff")).json();
    assert.match(data.staff.find(x => x.full_name === "QA Teacher " + suffix).joining_date, /^2027-01-15/);
  });
  await test("School registration form", async () => {
    await goto("/register");
    await page.getByLabel("School name", { exact: true }).fill("QA Academy");
    await page.getByLabel("Board", { exact: true }).selectOption("ICSE");
    await page.getByLabel("City", { exact: true }).fill("Patna");
    await page.getByLabel("Owner or principal name").fill("QA Owner");
    await page.getByLabel("Admin email").fill("qa-owner-" + suffix + "@example.test");
    await page.getByLabel("Password", { exact: true }).fill("QaTest12345!");
    await postClick(page.getByRole("button", { name: "Create school workspace" }), "auth/register");
    await page.waitForURL("**/dashboard");
  });
  console.log(results.map(([n, r]) => r + " " + n).join("\n"));
  console.log("Browser errors:", errors);
  await browser.close();
  if (results.some(([, r]) => r !== "PASS") || errors.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
