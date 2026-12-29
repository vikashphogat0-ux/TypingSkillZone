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
  pathname: "/results",
  search: "",
  assigned: "",
  assign(value) { this.assigned = value; }
};
globalThis.document = {
  getElementById(id) { return id === "app" ? appElement : null; },
  querySelectorAll() { return []; }
};

const resultsPage = await import("../frontend/app/results.js?student-results-regression");

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" }
  });
}

test("result history filters invalid identifiers and escapes all displayed record text", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => jsonResponse({
    results: [
      { id: 14, exam_name: "<img src=x onerror=alert(1)>", passage_number: 2, net_wpm: 42, accuracy: 98, qualification: "Qualified" },
      { id: "bad-id", exam_name: "Invalid row", net_wpm: 99 }
    ]
  });

  try {
    await resultsPage.renderResults();
    assert.match(appElement.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(appElement.innerHTML, /href="\/results\/14"/);
    assert.doesNotMatch(appElement.innerHTML, /href="\/results\/NaN"/);
    assert.doesNotMatch(appElement.innerHTML, /Invalid row/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("analytics retains verified summary when recent result history is unavailable", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes("/api/student/dashboard-summary")) {
      return jsonResponse({ summary: { totalTests: 7, practiceSeconds: 3600, averageNetWpm: 41.25, bestNetWpm: 58 } });
    }
    if (String(url).includes("/api/results?limit=100")) {
      return jsonResponse({ error: "Temporary history outage" }, 503);
    }
    throw new Error("Unexpected request: " + url);
  };

  try {
    await resultsPage.renderAnalytics();
    assert.match(appElement.innerHTML, /Completed attempts/);
    assert.match(appElement.innerHTML, /41\.3 WPM/);
    assert.match(appElement.innerHTML, /Recent attempt history is temporarily unavailable/);
    assert.match(appElement.innerHTML, /No verified net-speed values are available yet/);
    assert.doesNotMatch(appElement.innerHTML, /Temporary history outage/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("analytics excludes attempts without a verified net speed instead of plotting zero", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes("/api/student/dashboard-summary")) {
      return jsonResponse({ summary: { totalTests: 2, practiceSeconds: 600, averageNetWpm: 30, bestNetWpm: 42 } });
    }
    if (String(url).includes("/api/results?limit=100")) {
      return jsonResponse({ results: [
        { id: 2, net_wpm: null, exam_name: "Unevaluated" },
        { id: 3, net_wpm: 42, exam_name: "Verified" }
      ] });
    }
    throw new Error("Unexpected request: " + url);
  };

  try {
    await resultsPage.renderAnalytics();
    const columns = appElement.innerHTML.match(/class="trend-column"/g) || [];
    assert.equal(columns.length, 1);
    assert.match(appElement.innerHTML, /Verified · 42 WPM/);
    assert.doesNotMatch(appElement.innerHTML, /Unevaluated · 0 WPM/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("invalid result detail identifiers are rejected before an API request", async () => {
  const previousFetch = globalThis.fetch;
  let requested = false;
  globalThis.fetch = async () => {
    requested = true;
    throw new Error("A request should not be made");
  };

  try {
    await resultsPage.renderResultDetail("not-an-id");
    assert.match(appElement.innerHTML, /requested result identifier is invalid/i);
    assert.equal(requested, false);
  } finally {
    globalThis.fetch = previousFetch;
  }
});
