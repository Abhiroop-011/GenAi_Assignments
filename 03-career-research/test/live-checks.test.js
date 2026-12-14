import assert from "node:assert/strict";
import { test } from "node:test";
import { runLiveCases } from "../scripts/live-checks.js";
import { profile, response, source } from "../fixtures/research.js";

test("records every case after HTTP, network, tool, and answer validation failures", async () => {
  const cases = [
    { name: "Upstream failure", expectedStatus: 200 },
    { name: "Network failure", expectedStatus: 200 },
    { name: "Valid research", expectedStatus: 200 },
    { name: "Invalid input", expectedStatus: 400 },
    { name: "Outage did not reach tool", expectedStatus: 502, simulatedFailure: true },
    { name: "Verified outage", expectedStatus: 502, simulatedFailure: true },
    { name: "Unverified URL", expectedStatus: 200 },
  ].map((entry) => ({ ...entry, request: profile }));
  const events = [];
  const report = { results: [] };
  const recorded = [];
  const delays = [];
  let calls = 0;
  const passed = await runLiveCases({
    cases, endpoint: "http://localhost/live", failureEndpoint: "http://localhost/failure", events, report,
    onResult: (entry) => recorded.push(entry.name),
    pause: async (delay) => delays.push(delay),
    request: async (url) => {
      const index = calls++;
      assert.equal(url, cases[index].simulatedFailure ? "http://localhost/failure" : "http://localhost/live");
      if (index === 1) throw new Error("Private transport error containing a credential");
      if (index === 2 || index === 6) {
        events.push({ event: "tool_end", resultCount: 1, results: [source] });
        return { status: 200, json: async () => ({ response: index === 6 ? response.replace(source.url, "https://unverified.example/job") : response }) };
      }
      if (index === 5) events.push({ event: "tool_error", reason: "Simulated outage" });
      return { status: index === 3 ? 400 : 502, json: async () => ({ error: "Request failed" }) };
    },
  });
  assert.equal(passed, false);
  assert.equal(calls, cases.length);
  assert.deepEqual(recorded, cases.map((entry) => entry.name));
  assert.deepEqual(report.results.map((entry) => entry.passed), [false, false, true, true, false, true, false]);
  assert.equal(report.results[1].status, null);
  assert.equal(report.results[1].body, null);
  assert.match(report.results[0].checkError, /Expected HTTP 200; received HTTP 502/);
  assert.equal(report.results[3].toolTrace.length, 0);
  assert.equal(report.results[4].toolTrace.length, 0);
  assert.equal(report.results[5].toolTrace.length, 1);
  assert.equal(JSON.stringify(report).includes("credential"), false);
  assert.equal(report.results[2].toolTrace[0].results, undefined);
  assert.deepEqual(delays, [20000, 20000, 20000, 20000, 20000]);
});

test("passes only when every expected response and execution check passes", async () => {
  const events = [];
  const report = { results: [] };
  let calls = 0;
  const passed = await runLiveCases({
    cases: [200, 400, 502].map((expectedStatus) => ({ request: profile, expectedStatus, simulatedFailure: expectedStatus === 502 })),
    endpoint: "http://localhost/live", failureEndpoint: "http://localhost/failure", events, report,
    pause: async () => {},
    request: async () => {
      const status = [200, 400, 502][calls++];
      if (status === 200) events.push({ event: "tool_end", resultCount: 1, results: [source] });
      if (status === 502) events.push({ event: "tool_error" });
      return { status, json: async () => status === 200 ? { response } : { error: "Request failed" } };
    },
  });
  assert.equal(passed, true);
  assert.equal(report.results.length, 3);
  assert.ok(report.results.every((entry) => entry.passed && !entry.checkError));
});
