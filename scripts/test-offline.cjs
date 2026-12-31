const assert = require("node:assert/strict");
const base = process.env.OFFLINE_TEST_URL || "http://127.0.0.1:3011";
(async () => {
  assert.equal(process.env.ALLOW_OFFLINE_TEST_MUTATIONS, "1", "Explicitly enable isolated offline test mutations");
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
  const deviceCookie = process.env.OFFLINE_DEVICE_TOKEN ? `schoolos_device=${process.env.OFFLINE_DEVICE_TOKEN}` : "";
  const health = await (await fetch(base + "/api/v1/health", { headers: deviceCookie ? { Cookie: deviceCookie } : {} })).json();
  assert.equal(health.database, "SchoolOS device storage");
  let cookie = "";
  async function api(route, body, expected = 200) {
    const res = await fetch(base + "/api/v1/" + route, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...((cookie || deviceCookie) ? { Cookie: [deviceCookie, cookie].filter(Boolean).join("; ") } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await res.json();
    assert.equal(res.status, expected, route + " " + JSON.stringify(data));
    const session = res.headers.get("set-cookie");
    if (session) cookie = session.split(";")[0];
    return data;
  }
  const suffix = Date.now();
  await api("auth/register", { schoolName: "Offline QA " + suffix, ownerName: "QA Owner", email: `offline-${suffix}@example.test`, password: "OfflineTest123!" }, 201);
  const cls = await api("academics", { action: "create_class", name: "Class 6" }, 201);
  const sec = await api("academics", { action: "create_section", classId: cls.id, name: "A" }, 201);
  const subj = await api("academics", { action: "create_subject", name: "Mathematics" }, 201);
  const student = await api("students", { admissionNo: "QA-1", fullName: "Offline Student", dob: "2014-05-12", classId: cls.id, sectionId: sec.id, guardianName: "QA Guardian", guardianPhone: "9876543210" }, 201);
  const customStudent = await api("students", { admissionNo: "QA-2", fullName: "Custom Section Student", dob: "2014-06-01", classId: cls.id, sectionName: "Lotus", guardianName: "QA Guardian 2", guardianPhone: "9876543211" }, 201);
  const autoClassStudent = await api("students", { admissionNo: "QA-3", fullName: "Auto Class Student", dob: "2014-07-01", className: "Grade 9", sectionName: "Blue", guardianName: "QA Guardian 3", guardianPhone: "9876543212", guardianRelation: "Aunt" }, 201);
  const students = await api("students");
  assert.equal(students.students.find(s => s.id === student.id).section_id, sec.id);
  assert.equal(students.students.find(s => s.id === customStudent.id).section_name, "Lotus");
  assert.equal(students.students.find(s => s.id === autoClassStudent.id).class_name, "Grade 9");
  assert.equal(students.students.find(s => s.id === autoClassStudent.id).section_name, "Blue");
  const customHw = await api("homework", { className: "Grade 10", sectionName: "Sunflower", subjectName: "Robotics", title: "Practice", instructions: "Complete chapter 1.", dueDate: "2030-02-15" }, 201);
  assert.ok(customHw.sectionId);
  const attMissing = await api("attendance?mode=daily&date=2030-02-12&classId=" + cls.id + "&sectionName=DoesNotExist");
  assert.equal(attMissing.students.length, 0);
  await api("attendance", { sectionId: sec.id, date: "2030-02-12", records: [{ studentId: student.id, status: "present" }] }, 201);
  const attendance = await api("attendance?classId=" + cls.id + "&sectionName=a&date=2030-02-12");
  assert.equal(attendance.students[0].attendance_status, "present");
  const tt = await api("timetable");
  const ttSlot = await api("timetable", { className: "Grade 10", sectionName: "Maple", dayOfWeek: 1, periodId: tt.periods[0].id, subjectName: "Music" }, 200);
  assert.ok(ttSlot.sectionId);
  const ttMissing = await api("timetable?classId=" + cls.id + "&sectionName=NoSuchSection");
  assert.equal(ttMissing.entries.length, 0);
  await api("fees/actions", { action: "create_invoice", studentId: student.id, billingLabel: "February", dueDate: "2030-02-20", amountRupees: 1000 }, 201);
  const fees = await api("fees");
  assert.ok(fees.invoices.length);
  await api("fees/payments", { invoiceId: fees.invoices[0].id, amountRupees: 500, paidOn: "2030-02-12" }, 201);
  for (const route of ["dashboard", "academics", "exams", "timetable", "homework", "notices", "staff", "settings", "reports?type=students"]) await api(route);
  console.log("PASS Offline registration, academics, students, custom sections, attendance, fees, timetable, homework and module reads");
})().catch(error => { console.error(error); process.exitCode = 1; });
