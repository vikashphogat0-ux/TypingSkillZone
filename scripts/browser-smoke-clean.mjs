import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { chromium } from "playwright";

const root = process.cwd();
const port = Number(process.env.CLEAN_FRONTEND_SMOKE_PORT || 8788);
const base = "http://127.0.0.1:" + port;
const fixture = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/exam-catalogue-profiles.json"), "utf8")).exams;
const exams = fixture.map((exam, index) => ({ ...exam, id: exam.id || index + 1, status: "active" }));
const aiims = exams.find(exam => /^AIIMS_CRE_.*(LDC|UDC|JAA|SAA)/i.test(String(exam.code))) || exams.find(exam => String(exam.code).startsWith("AIIMS_CRE_")) || exams[0];
const capf = exams.find(exam => exam.code === "CAPF_DIRECT_2024_BSF_HCM_EN") || exams[0];
const passage = {
  id: 21, profile_id: 11, exam_id: aiims.id, exam_code: aiims.code, exam_name: aiims.name,
  language: "English", passage_number: 1, title: "Browser smoke timed passage",
  status: "published", word_count: 525, format: "paragraph", difficulty: "standard", duration_minutes: 15, duration_seconds: 900,
  input_mode: "screen-to-screen", backspace_allowed: 1, delete_allowed: 0,
  arrow_keys_allowed: 0, paste_disabled: 1, passing_wpm: 35, passing_accuracy: 90,
  profile_configuration: JSON.stringify({ aiims_cre_config: {
    inputMode: "screen-to-screen", durationSeconds: 900, minimumNetWpm: 35, minimumKeystrokes: 2625,
    keyboardOptions: ["QWERTY"], passageFormats: ["paragraph", "continuous"],
    backspaceAllowed: true, retypeAllowed: false, wordHighlightingEnabled: false,
    errorHighlightingEnabled: false, autoScrollEnabled: true
  }}),
  content: Array.from({ length: 525 }, (_, i) => ["Government","typing","practice","requires","careful","accuracy","steady","rhythm"][i % 8]).join(" ")
};
const paperPassage = { ...passage, id: 22, profile_id: 12, exam_id: capf.id, exam_code: capf.code, exam_name: capf.name, duration_minutes: 10, duration_seconds: 600, input_mode: "paper-to-screen", passing_wpm: 35, profile_configuration: JSON.stringify({ native_exam_config: { durationSeconds: 600, inputMode: "paper-to-screen" } }) };
const lifecyclePassage = {
  id: 41, profile_id: 41, exam_id: 41, exam_code: "E2E_GENERIC_EN", exam_name: "Typing Lifecycle E2E",
  language: "English", passage_number: 1, title: "Complete lifecycle fixture",
  status: "published", word_count: 11, format: "paragraph", difficulty: "standard",
  duration_minutes: 10, duration_seconds: 600, input_mode: "screen-to-screen",
  backspace_allowed: 1, delete_allowed: 1, arrow_keys_allowed: 1, paste_disabled: 1,
  profile_configuration: JSON.stringify({ timed_practice: { durationSeconds: 600, allowEarlySubmission: true } }),
  content: "The quick brown fox jumps over the quiet river every morning."
};
const routes = [
  "/", "/about", "/contact", "/privacy", "/terms", "/resources", "/faq", "/exams", "/exams/" + encodeURIComponent(aiims.code),
  "/login", "/register", "/dashboard", "/passages", "/test/11/21", "/test/12/22?mode=exam&displayMode=paper-to-screen", "/test/41/41?mode=exam",
  "/results", "/results/1", "/analytics", "/profile",
  "/admin/login", "/admin", "/admin/passages", "/admin/profiles",
  "/admin/students", "/admin/student-profiles", "/admin/roles", "/admin/audit", "/admin/diagnostics", "/rebuild"
];
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2"
};
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, base).pathname); }
  catch { res.writeHead(400).end("Bad request"); return; }
  if (pathname === "/" || pathname === "/rebuild" || pathname.startsWith("/rebuild/")
    || ["/about","/contact","/privacy","/terms","/resources","/faq","/login","/register","/dashboard","/practice","/passages","/exams","/results","/analytics","/profile",
      "/admin/login","/admin","/admin/passages","/admin/profiles","/admin/students","/admin/student-profiles","/admin/roles","/admin/audit","/admin/diagnostics"].includes(pathname)
    || pathname.startsWith("/exams/") || pathname.startsWith("/results/") || pathname.startsWith("/test/")) {
    pathname = "/frontend/index.html";
  }
  const filename = path.resolve(root, "." + pathname);
  if (filename !== root && !filename.startsWith(root + path.sep)) { res.writeHead(403).end("Forbidden"); return; }
  fs.stat(filename, (error, stat) => {
    if (error || !stat.isFile()) { res.writeHead(404).end("Not found"); return; }
    res.writeHead(200, { "Content-Type": mime[path.extname(filename).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(filename).pipe(res);
  });
});
await new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve); });

let browser;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const target of routes) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const pageErrors = [], assetErrors = [];
    await page.addInitScript(() => {
      localStorage.setItem("tsz_admin_auth_token", "browser-smoke-admin-token");
      localStorage.setItem("tsz_auth_token", "browser-smoke-student-token");
    });
    let timerStartRequests = 0;
    const activePassage = target.includes("displayMode=paper-to-screen") ? paperPassage : target.startsWith("/test/41/41") ? lifecyclePassage : passage;
    const apiRequests = [];
    let lifecycleTypedText = "";
    let resultPostAttempts = 0;
    await page.route("**/api/**", async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      let requestBody = null;
      try { requestBody = request.postDataJSON(); } catch {}
      apiRequests.push({ method: request.method(), pathname, body: requestBody });
      let data = { success: true };
      let responseStatus = 200;
      if (pathname === "/api/exams") data = { success: true, exams };
      else if (pathname.startsWith("/api/exams/")) data = { success: true, exam: exams.find(x => x.code === decodeURIComponent(pathname.split("/").pop())) || aiims };
      else if (pathname === "/api/admin/me") data = { success: true, user: { id: 1, name: "Smoke Administrator", role: "SUPER_ADMIN" } };
      else if (pathname === "/api/admin/exams") data = { success: true, exams };
      else if (pathname === "/api/admin/passages") data = { success: true, passages: [] };
      else if (pathname === "/api/admin/students") data = { success: true, students: [{ id: 2, name: "Smoke Candidate", email: "candidate@example.test", role: "USER", status: "active", profile_count: 0, result_count: 0 }] };
      else if (pathname === "/api/admin/roles") data = { success: true, roles: [{ id: 1, code: "USER", name: "Student", description: "Student account", is_system: 1, user_count: 1, permissions: [{ code: "practice:read", description: "Read practice" }] }, { id: 2, code: "SUPER_ADMIN", name: "Super Admin", description: "Platform administrator", is_system: 1, user_count: 1, permissions: [{ code: "admin:all", description: "All admin operations" }] }] };
      else if (pathname === "/api/admin/diagnostics") data = { success: true, status: "healthy", checkedAt: "2026-12-28T00:00:00Z", summary: { passed: 8, warnings: 0, failed: 0 }, checks: [{ name: "Cloudflare D1 connection", status: "ok", detail: "Database query completed successfully." }] };
      else if (pathname === "/api/admin/exam-profiles") data = { success: true, profiles: [] };
      else if (pathname === "/api/admin/audit-logs") data = { success: true, logs: [] };
      else if (pathname === "/api/student/profiles/ensure" && request.method() === "POST") data = { success: true, profile: { id: 11, exam_id: aiims.id, language: "English", keyboard: "QWERTY" } };
      else if (pathname === "/api/user/profile") data = { success: true, user: { id: 2, name: "Smoke Candidate", email: "candidate@example.test", profileCompletion: 60, plan: "free" } };
      else if (pathname === "/api/student/profiles") data = { success: true, profiles: [] };
      else if (pathname === "/api/practice/passages" && request.method() === "GET") data = { success: true, passages: [activePassage], availability: { publishedPassages: 1 } };
      else if (pathname.startsWith("/api/practice/passages/")) data = { success: true, passage: activePassage };
      else if (pathname === "/api/practice/sessions" && request.method() === "POST") data = { success: true, session: { id: 123 } };
      else if (pathname === "/api/practice/sessions/123/start" && request.method() === "POST") { timerStartRequests++; data = { success: true, session: { id: 123, typing_started_at: "2026-12-31T10:00:00.000Z", server_now: "2026-12-31T10:00:00.000Z" } }; }
      else if (pathname === "/api/practice/sessions/123" && request.method() === "PATCH") {
        lifecycleTypedText = String(requestBody?.typedText ?? "");
        data = { success: true, session: { id: 123, status: "completed", typed_text: lifecycleTypedText } };
      }
      else if (pathname === "/api/results" && request.method() === "POST") {
        resultPostAttempts++;
        if (target.startsWith("/test/41/41") && resultPostAttempts === 1) {
          responseStatus = 503;
          data = { success: false, error: "Temporary result storage failure" };
        } else data = { success: true, result: { id: 1 } };
      }
      else if (pathname === "/api/results/1/analysis") data = {
        success: true,
        result: { id: 1, exam_name: target.startsWith("/test/41/41") ? lifecyclePassage.exam_name : aiims.name, examination_code: target.startsWith("/test/41/41") ? lifecyclePassage.exam_code : aiims.code, passage_number: 1, gross_wpm: 40, net_wpm: 38, accuracy: 97.5, total_errors: target.startsWith("/test/41/41") ? 1 : 3, qualification: "Qualified", typed_keystrokes: lifecycleTypedText.length },
        metrics: { durationSeconds: 30, typedKeystrokes: lifecycleTypedText.length, errorCheckingPerformed: true },
        referenceText: target.startsWith("/test/41/41") ? lifecyclePassage.content : passage.content,
        typedText: target.startsWith("/test/41/41") ? lifecycleTypedText : passage.content,
        analysis: target.startsWith("/test/41/41")
          ? { summary: { wordErrorCount: 1 }, wordStats: { exactWords: 10, unattemptedWords: 0, omissions: 0, extraWords: 0, spacingErrors: 0 }, rows: [{ status: "wrong", errorType: "spelling", expected: "quick", typed: "quik", characterDiffs: [] }] }
          : { summary: { wordErrorCount: 0 }, rows: [] }
      };
      else if (pathname === "/api/results" || pathname === "/api/results/recent") data = { success: true, results: [] };
      else if (pathname === "/api/student/dashboard-summary") data = { success: true, summary: { totalTests: 0, averageNetWpm: null, bestNetWpm: null, averageAccuracy: null }, latestProfileResults: [] };
      if (apiRequests.length) apiRequests[apiRequests.length - 1].response = data;
      await route.fulfill({ status: responseStatus, contentType: "application/json", body: JSON.stringify(data) });
    });
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("response", response => {
      const type = response.request().resourceType();
      if (["script","stylesheet","image","font"].includes(type) && response.status() >= 400
        && new URL(response.url()).hostname === "127.0.0.1") assetErrors.push(response.status() + " " + response.url());
    });
    try {
      const response = await page.goto(base + target, { waitUntil: "domcontentloaded", timeout: 10000 });
      const expectedText = target.startsWith("/exams/") ? "Start timed test"
        : target === "/admin/passages" ? "One source. Multiple exam profiles."
        : target === "/admin/profiles" ? "Approved exam profiles"
        : target === "/admin/students" ? "Student and staff accounts"
        : target === "/admin/roles" ? "Access and roles"
        : target === "/admin/diagnostics" ? "System diagnostics" : "";
      if (expectedText) {
        await page.waitForFunction(value => document.body?.innerText?.includes(value), expectedText, { timeout: 10000 });
      } else {
        await page.waitForFunction(() => {
          const app = document.querySelector("#app");
          return app && app.textContent.trim().length > 30 && !/Loading TypingSkillZone/i.test(app.textContent);
        }, null, { timeout: 10000 });
      }
      await page.waitForTimeout(350);
      if (!response || response.status() >= 400) failures.push(target + ": HTTP " + (response?.status() ?? "no response"));
      if (!(await page.title()).includes("TypingSkillZone")) failures.push(target + ": missing product title");
      if (pageErrors.length) failures.push(target + ": JS errors: " + pageErrors.join(" | "));
      if (assetErrors.length) failures.push(target + ": asset errors: " + assetErrors.join(" | "));
      const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, offenders: [...document.querySelectorAll("body *")].filter(el => { const r=el.getBoundingClientRect(); return r.width>0 && (r.right>innerWidth+1 || r.left < -1) && getComputedStyle(el).position!=="fixed"; }).slice(0,8).map(el => ({tag:el.tagName, className:typeof el.className==="string"?el.className:"", id:el.id, width:Math.round(el.getBoundingClientRect().width), left:Math.round(el.getBoundingClientRect().left), right:Math.round(el.getBoundingClientRect().right)})) }));
      if (overflow.width > 391) failures.push(target + ": horizontal overflow at 390px: " + JSON.stringify(overflow));
      if (target === "/") {
        const state = await page.evaluate(() => ({
          categories: document.querySelectorAll("details.category").length,
          profiles: document.querySelectorAll("details.category .profile-card").length,
          expanded: document.querySelectorAll("details.category[open]").length
        }));
        if (state.categories !== 7 || state.profiles !== 41 || state.expanded !== 0) failures.push("homepage category-first catalogue failed: " + JSON.stringify(state));
      }
      if (target.startsWith("/exams/")) {
        const text = await page.locator("body").innerText();
        if (!text.includes("Choose your passage") || !text.includes("Start timed test")) failures.push("exam landing page did not show its published passage library");
      }
      if (target === "/dashboard" || target === "/passages") {
        if (/add a profile|create profile/i.test(await page.locator("body").innerText())) failures.push(target + ": legacy Add profile action remains visible");
      }
      if (target === "/test/11/21") {
        await page.waitForFunction(() => document.querySelector("#test-input") && !document.querySelector("#test-input").disabled, null, { timeout: 10000 }).catch(() => {});
        const state = await page.evaluate(() => ({
          inputReady: Boolean(document.querySelector("#test-input") && !document.querySelector("#test-input").disabled),
          startVisible: Boolean(document.querySelector("#test-start") && !document.querySelector("#test-start").hidden),
          liveStats: document.querySelectorAll(".test-live-stat,.live-wpm,.live-errors").length
        }));
        const notice = await page.locator("#test-message").textContent().catch(() => ""); if (!state.inputReady || state.startVisible || state.liveStats || timerStartRequests !== 0 || !notice?.includes("countdown starts with your first character")) failures.push("timed test did not wait for the first character before starting the server timer: " + JSON.stringify({ ...state, timerStartRequests, notice, apiRequests }));
      }
      if (target === "/test/41/41?mode=exam") {
        await page.waitForFunction(() => document.querySelector("#test-input") && !document.querySelector("#test-input").disabled, null, { timeout: 10000 });
        const input = page.locator("#test-input");
        await input.fill("The quik brown fox jumps over the quiet river every morning.");
        const submit = page.locator("#test-submit");
        await page.waitForFunction(() => {
          const button = document.querySelector("#test-submit");
          return button && !button.disabled;
        }, null, { timeout: 10000 });
        await submit.click();
        await page.waitForFunction(() => document.querySelector("#test-submit")?.textContent?.includes("Retry result"), null, { timeout: 10000 });
        const firstRecoveryState = {
          patchCount: apiRequests.filter(call => call.method === "PATCH" && call.pathname === "/api/practice/sessions/123").length,
          resultPostAttempts
        };
        if (firstRecoveryState.patchCount !== 1 || firstRecoveryState.resultPostAttempts !== 1) failures.push("first result-save failure did not preserve a single completed session for recovery: " + JSON.stringify(firstRecoveryState));
        await submit.click();
        await page.waitForFunction(() => document.querySelector("#app")?.innerText?.includes("Your typing result"), null, { timeout: 10000 });
        const report = await page.locator("#app").innerText();
        const expectedCalls = [
          ["POST", "/api/practice/sessions"],
          ["POST", "/api/practice/sessions/123/start"],
          ["PATCH", "/api/practice/sessions/123"],
          ["POST", "/api/results"],
          ["GET", "/api/results/1/analysis"]
        ];
        for (const [method, pathname] of expectedCalls) {
          if (!apiRequests.some(call => call.method === method && call.pathname === pathname)) failures.push("typing lifecycle missed " + method + " " + pathname + ": " + JSON.stringify(apiRequests));
        }
        const submitted = apiRequests.find(call => call.method === "PATCH" && call.pathname === "/api/practice/sessions/123")?.body?.typedText;
        if (submitted !== "The quik brown fox jumps over the quiet river every morning.") failures.push("typing lifecycle did not persist the exact submitted transcript: " + JSON.stringify(submitted));
        for (const required of ["SPELLING ERROR · FULL", "Original passage", "Your submission", "The quik brown fox"]) {
          if (!report.includes(required)) failures.push("saved result report omitted " + required);
        }
        if (timerStartRequests !== 1) failures.push("typing lifecycle did not start exactly one server timer: " + timerStartRequests);
        if (resultPostAttempts !== 2) failures.push("result recovery did not retry result creation exactly once: " + resultPostAttempts);
        if (apiRequests.filter(call => call.method === "PATCH" && call.pathname === "/api/practice/sessions/123").length !== 1) failures.push("result recovery re-submitted the completed typing transcript instead of recovering the saved attempt.");
      }
      if (target.includes("displayMode=paper-to-screen")) {
        await page.waitForFunction(() => {
          const button = document.querySelector("#download-paper-reference");
          return button && !button.hidden && !button.disabled;
        }, null, { timeout: 10000 });
        const [download] = await Promise.all([
          page.waitForEvent("download", { timeout: 20000 }),
          page.locator("#download-paper-reference").click()
        ]);
        const downloadedPath = await download.path();
        if (!downloadedPath) throw new Error("A4 PDF download did not produce a readable file");
        const pdf = fs.readFileSync(downloadedPath);
        const source = pdf.toString("latin1");
        if (!source.startsWith("%PDF-1.4")) failures.push("A4 export did not produce a PDF 1.4 document");
        if (!/\/Count 1\b/.test(source)) failures.push("A4 export did not contain exactly one page");
        if (!/\/MediaBox \[0 0 595\.28 841\.89\]/.test(source)) failures.push("A4 export did not use the A4 page dimensions");
        if (pdf.length < 12000) failures.push("A4 export is unexpectedly small; canvas rendering may have failed");
      }
      if (target === "/admin/passages") {
        const text = await page.locator("body").innerText();
        if (!text.includes("Passage Studio") || !text.includes("One source. Multiple exam profiles.")) failures.push("Passage Studio workspace did not render");
      }
      if (target === "/admin/roles" && !(await page.locator("body").innerText()).includes("Access and roles")) failures.push("admin roles workspace did not render");
      if (target === "/admin/diagnostics" && !(await page.locator("body").innerText()).includes("System diagnostics")) failures.push("admin diagnostics workspace did not render");
      if (target === "/admin/students" && !(await page.locator("body").innerText()).includes("Student and staff accounts")) failures.push("student account role controls did not render");
      if (target === "/admin/profiles") {
        const text = await page.locator("body").innerText();
        if (!text.includes("Approved exam profiles") || !text.includes("Configure rules")) failures.push("admin profile configuration workspace did not render");
      }
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({ title: document.title, text: (document.querySelector("#app")?.innerText || document.body?.innerText || "").slice(0,1800) })).catch(() => ({}));
      failures.push(target + ": " + error.message + " | diagnostics=" + JSON.stringify({ diagnostic, pageErrors, apiRequests }));
    } finally {
      await page.close();
    }
  }
  console.log(JSON.stringify({ cleanFrontendRoutes: routes.length, failures }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
