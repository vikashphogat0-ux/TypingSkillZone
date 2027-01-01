import test from "node:test";
import assert from "node:assert/strict";

const storage = new Map([["tsz_auth_token", "student-test-token"]]);
const appElement = { innerHTML: "" };
globalThis.localStorage = {
  getItem(key) { return storage.get(key) || null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};
globalThis.location = {
  pathname: "/dashboard",
  search: "",
  assigned: "",
  assign(value) { this.assigned = value; }
};
globalThis.document = {
  getElementById(id) { return id === "app" ? appElement : null; },
  querySelectorAll() { return []; }
};

const workspace = await import("../frontend/app/student.js?student-workspace-regression");

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

test("dashboard remains usable when the optional recent-results request fails", async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    if (String(url).includes("/api/user/profile")) return jsonResponse({ user: { name: "Candidate" } });
    if (String(url).includes("/api/student/profiles")) return jsonResponse({ profiles: [{ id: 8, exam_code: "SSC_CHSL", exam_name: "SSC CHSL", language: "English", keyboard: "QWERTY" }] });
    if (String(url).includes("/api/student/dashboard-summary")) return jsonResponse({
      summary: { totalTests: 4, averageNetWpm: 38.5, bestNetWpm: 45, averageAccuracy: 97 },
      latestProfileResults: [{ profileId: 8, netWpm: 45, accuracy: 98 }]
    });
    if (String(url).includes("/api/results?limit=5")) return jsonResponse({ error: "Temporary results outage" }, 503);
    throw new Error("Unexpected request: " + url);
  };

  try {
    await workspace.renderDashboard();
    assert.match(appElement.innerHTML, /Welcome back, Candidate/);
    assert.match(appElement.innerHTML, /SSC CHSL/);
    assert.match(appElement.innerHTML, /38\.5 WPM/);
    assert.match(appElement.innerHTML, /Recent activity is temporarily unavailable/);
    assert.doesNotMatch(appElement.innerHTML, /Unable to load your workspace/);
    assert.equal(calls.length, 5);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("passage cards escape untrusted content and omit invalid passage identifiers", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.location.search = "?profileId=12";
  globalThis.fetch = async url => {
    assert.match(String(url), /profileId=12/);
    return jsonResponse({
      profile: { exam_code: "SSC_CHSL", exam_name: "SSC CHSL", exam_language: "English", duration_minutes: 10 },
      passages: [
        { id: 21, passage_number: 3, title: "<img src=x onerror=alert(1)>", word_count: 100, language: "English" },
        { id: "invalid-id", passage_number: "<svg onload=alert(1)>", title: "Invalid row", word_count: 20 }
      ]
    });
  };

  try {
    await workspace.renderPassages();
    assert.match(appElement.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(appElement.innerHTML, /Start timed test/);
    assert.doesNotMatch(appElement.innerHTML, /<img src=x onerror/);
    assert.doesNotMatch(appElement.innerHTML, /test\/12\/NaN/);
    assert.doesNotMatch(appElement.innerHTML, /Invalid row/);
    assert.match(appElement.innerHTML, /published passages? available/);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.location.search = "";
  }
});
