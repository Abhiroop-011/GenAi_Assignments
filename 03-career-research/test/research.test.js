import assert from "node:assert/strict";
import { test } from "node:test";
import { createResearcher } from "../src/research.js";
import { describeError } from "../src/errors.js";
import { profile, response, source, simulateSearch } from "../fixtures/research.js";

const final = (content = response) => ({ messages: [{ type: "ai", content }] });

test("returns only the final text after an observed search and records evidence", async () => {
  const events = [];
  const agent = { invoke: async (input, options) => {
    assert.deepEqual(JSON.parse(input.messages[0].content).profile, profile);
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.recursionLimit, 20);
    await simulateSearch(options.callbacks[0]);
    return { messages: [{ type: "tool", content: "Raw result" }, ...final().messages] };
  } };
  const analyze = createResearcher(agent, "tavily_search", { onTrace: (event) => events.push(event) });
  assert.equal(await analyze(profile), response);
  assert.deepEqual(events.map((event) => event.event), ["tool_start", "tool_end"]);
  assert.deepEqual(events[1].results, [source]);
  assert.equal(events[0].requestId, events[1].requestId);
});

test("rejects a fluent answer when no search actually executed", async () => {
  const analyze = createResearcher({ invoke: async () => final() }, "tavily_search", { onTrace() {} });
  await assert.rejects(analyze(profile), /No verified search evidence/);
});

test("does not reuse evidence between concurrent profiles", async () => {
  const agent = { invoke: async (input, options) => {
    const received = JSON.parse(input.messages[0].content).profile;
    if (received.location === "India") await simulateSearch(options.callbacks[0]);
    return final();
  } };
  const analyze = createResearcher(agent, "tavily_search", { onTrace() {} });
  const results = await Promise.allSettled([analyze(profile), analyze({ ...profile, location: "Germany" })]);
  assert.equal(results[0].status, "fulfilled");
  assert.equal(results[1].status, "rejected");
});

test("rejects failed, empty, and malformed search evidence without exposing details", async () => {
  for (const options of [{ error: true }, { result: { results: [] } }, { result: { error: "Private provider details" } }]) {
    const events = [];
    const analyze = createResearcher({ invoke: async (_input, config) => {
      await simulateSearch(config.callbacks[0], options);
      return final();
    } }, "tavily_search", { onTrace: (event) => events.push(event) });
    await assert.rejects(analyze(profile), /No verified search evidence/);
    assert.equal(JSON.stringify(events).includes("Private provider"), false);
  }
});

test("rejects tool messages, unfinished tool calls, and empty final answers", async () => {
  for (const last of [
    { type: "tool", content: response },
    { type: "ai", content: response, tool_calls: [{ name: "tavily_search" }] },
    { type: "ai", content: " " },
    { type: "human", content: response },
  ]) {
    const analyze = createResearcher({ invoke: async (_input, options) => {
      await simulateSearch(options.callbacks[0]);
      return { messages: [last] };
    } }, "tavily_search", { onTrace() {} });
    await assert.rejects(analyze(profile));
  }
});

test("preserves model failures for the endpoint's generic error handler", async () => {
  const error = new Error("Provider unavailable");
  const analyze = createResearcher({ invoke: async () => { throw error; } }, "tavily_search", { onTrace() {} });
  await assert.rejects(analyze(profile), (received) => received === error);
});

test("records Gemini statusCode failures without logging provider secrets", async () => {
  const providerError = Object.assign(new Error("Private key and request details"), {
    statusCode: 429,
    url: "https://provider.example?key=private-key",
    data: { secret: "private-key" },
  });
  const error = new Error("Agent failed", { cause: providerError });
  const events = [];
  const analyze = createResearcher({ invoke: async () => { throw error; } }, "tavily_search", { onTrace: (event) => events.push(event) });
  await assert.rejects(analyze(profile), (received) => received === error);
  assert.equal(events.length, 1);
  assert.equal(events[0].event, "agent_error");
  assert.equal(events[0].status, 429);
  assert.equal(events[0].reason, "Upstream rate limit or quota exceeded");
  assert.equal(events[0].stage, "agent_execution");
  assert.equal(events[0].searchStarted, false);
  assert.equal(JSON.stringify(events).includes("private-key"), false);
  assert.equal(JSON.stringify(events).includes("Private key"), false);
});

test("classifies safe diagnostics without assuming every failure is quota-related", () => {
  assert.deepEqual(describeError({ status: 503 }), { status: 503, reason: "Upstream service failed" });
  assert.deepEqual(describeError({ statusCode: 403 }), { status: 403, reason: "Upstream authentication or permission failure" });
  assert.deepEqual(describeError({ name: "TimeoutError" }), { status: "unknown", reason: "Research request timed out" });
  const cyclic = new Error("Private unknown failure");
  cyclic.cause = cyclic;
  assert.deepEqual(describeError(cyclic), { status: "unknown", reason: "Research failed without an upstream HTTP status" });
});
