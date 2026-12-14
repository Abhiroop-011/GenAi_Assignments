import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { createApp } from "../src/app.js";

async function start(t, answer) {
  const server = createApp(answer, "/test/chat").listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async (body, raw = false) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/test/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: raw ? body : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
}

test("normalizes the prompt and returns only final response text", async t => {
  const received = [];
  const post = await start(t, async prompt => { received.push(prompt); return " Answer "; });
  assert.deepEqual(await post({ prompt: " Question ", extra: true }), { status: 200, body: { response: "Answer" } });
  assert.deepEqual(received, ["Question"]);
});

test("rejects invalid input before calling the model", async t => {
  let calls = 0;
  const post = await start(t, async () => { calls++; return "Unexpected"; });
  for (const body of [null, [], {}, { prompt: "" }, { prompt: " " }, { prompt: 1 }, { prompt: null }, { prompt: [] }, { prompt: {} }]) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal((await post('{"prompt":', true)).status, 400);
  assert.equal((await post({ prompt: "x".repeat(17000) })).status, 400);
  assert.equal(calls, 0);
});

test("provider failures and empty answers return generic 502 errors", async t => {
  for (const answer of [undefined, null, "", " ", {}, new Error("Private API credentials")]) {
    const post = await start(t, async () => { if (answer instanceof Error) throw answer; return answer; });
    const result = await post({ prompt: "Question" });
    assert.equal(result.status, 502);
    assert.equal(result.body.response, undefined);
    assert.equal(JSON.stringify(result).includes("credentials"), false);
  }
});
