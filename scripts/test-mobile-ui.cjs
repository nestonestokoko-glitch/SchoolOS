const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.QA_BASE_URL || "http://localhost:3001";

(async () => {
  const url = new URL(base);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "Use a loopback QA server.");
  const health = await (await fetch(base + "/api/v1/health")).json();
  assert.ok(health.connected && /^schoolosqa[0-9a-f]{16}$/.test(health.database), "Use an isolated QA database.");
  const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined, headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(base + "/login");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/dashboard");
    await page.goto(base + "/students?create=1");
    const dialog = page.getByRole("dialog", { name: "Add New Student" });
    await dialog.waitFor();
    await dialog.getByPlaceholder("Student full name").fill("Mobile test");
    await dialog.locator('input[type="date"]').fill("2014-05-12");
    await dialog.locator("#student-class").fill("Class 6");
    await dialog.locator("#student-section").fill("A");
    assert.equal(await dialog.locator("#student-class").inputValue(), "Class 6");
    assert.equal(await dialog.locator("#student-section").inputValue(), "A");
    assert.equal(await dialog.locator('input[type="date"]').inputValue(), "2014-05-12");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Page overflows horizontally");
    await dialog.getByRole("button", { name: "Back" }).click();
    assert.equal(await dialog.isVisible(), false);
    assert.deepEqual(errors, []);
    console.log("PASS Mobile student form, date, class/section placeholder inputs and Back button");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
