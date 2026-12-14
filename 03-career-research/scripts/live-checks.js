import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";
import { validateResearch } from "../src/evidence.js";

export async function runLiveCases({ cases, endpoint, failureEndpoint, events, report, onResult, request = fetch, pause = setTimeout }) {
  for (const [index, entry] of cases.entries()) {
    const eventStart = events.length;
    const url = entry.simulatedFailure ? failureEndpoint : endpoint;
    const recorded = {
      ...entry,
      endpoint: url,
      mode: entry.simulatedFailure ? "simulated_search_failure" : "live",
      status: null,
      body: null,
      toolTrace: [],
      passed: false,
    };
    let checkError = "The request did not return a readable JSON response";
    try {
      const result = await request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry.request),
        signal: AbortSignal.timeout(105000),
      });
      recorded.status = result.status;
      recorded.body = await result.json();
      const caseEvents = events.slice(eventStart);
      checkError = `Expected HTTP ${entry.expectedStatus}; received HTTP ${result.status}`;
      assert.equal(result.status, entry.expectedStatus);
      if (entry.expectedStatus === 200) {
        checkError = "Expected only a response field backed by successful search evidence and the required answer format";
        assert.deepEqual(Object.keys(recorded.body), ["response"]);
        assert.ok(caseEvents.some((event) => event.event === "tool_end" && event.resultCount > 0));
        validateResearch(recorded.body.response, caseEvents.flatMap((event) => event.results ?? []));
      } else if (entry.expectedStatus === 400) {
        checkError = "Invalid input unexpectedly invoked an upstream service";
        assert.equal(caseEvents.length, 0);
      } else {
        checkError = "The simulated search outage did not reach the failing search tool";
        assert.ok(caseEvents.some((event) => event.event === "tool_error"));
      }
      recorded.passed = true;
    } catch {
      recorded.checkError = checkError;
    } finally {
      recorded.toolTrace = events.slice(eventStart).map(({ results, ...summary }) => summary);
      report.results.push(recorded);
      onResult?.(recorded);
    }
    if (entry.expectedStatus !== 400 && index < cases.length - 1) await pause(20000);
  }
  return report.results.every((entry) => entry.passed);
}
