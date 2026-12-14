import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createResearcher } from "../src/research.js";
import { profile, response, simulateSearch } from "../fixtures/research.js";

async function startApp(t, analyze) {
  const server = createApp(analyze).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return async (body, raw = false) => {
    const result = await fetch(`http://127.0.0.1:${server.address().port}/career/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ? body : JSON.stringify(body),
    });
    return { status: result.status, body: await result.json() };
  };
}

test("accepts and normalizes profiles, including an empty skills array", async (t) => {
  const inputs = [];
  const post = await startApp(t, async (input) => { inputs.push(input); return ` ${response} `; });
  for (const skills of [[], [" JavaScript ", " Node.js "]]) {
    const result = await post({ ...profile, targetRole: " Backend Developer ", currentSkills: skills, extra: "unused" });
    assert.deepEqual(result, { status: 200, body: { response } });
    assert.deepEqual(inputs.at(-1), { ...profile, currentSkills: skills.map((skill) => skill.trim()) });
  }
});

test("rejects invalid profiles and JSON before any AI or search call", async (t) => {
  let calls = 0;
  const post = await startApp(t, async () => { calls += 1; return response; });
  const invalid = [null, [], "text", 123, {}];
  for (const field of ["targetRole", "experienceLevel", "location"]) {
    for (const value of [undefined, "", " ", 123, null, [], {}]) invalid.push({ ...profile, [field]: value });
  }
  for (const value of [undefined, null, "JavaScript", 123, {}, [123], [null], [""], [" "], [{}]]) invalid.push({ ...profile, currentSkills: value });
  for (const input of invalid) assert.equal((await post(input)).status, 400);
  for (const raw of ['{"targetRole":', ""]) assert.equal((await post(raw, true)).status, 400);
  assert.equal((await post({ ...profile, targetRole: "a".repeat(33000) })).status, 400);
  assert.equal(calls, 0);
});

test("search failure produces a clear 502 without invented research", async (t) => {
  const analyze = createResearcher({ invoke: async (_input, options) => {
    await simulateSearch(options.callbacks[0], { error: true });
    return { messages: [{ type: "ai", content: response }] };
  } }, "tavily_search", { onTrace() {} });
  const post = await startApp(t, analyze);
  const result = await post(profile);
  assert.equal(result.status, 502);
  assert.match(result.body.error, /verified search evidence/);
  assert.equal(result.body.response, undefined);
});

test("empty answers and upstream failures never produce a successful response", async (t) => {
  for (const value of [undefined, null, "", " ", [], new Error("Private provider details")]) {
    const post = await startApp(t, async () => { if (value instanceof Error) throw value; return value; });
    const result = await post(profile);
    assert.equal(result.status, 502);
    assert.equal(JSON.stringify(result).includes("Private provider details"), false);
  }
});
