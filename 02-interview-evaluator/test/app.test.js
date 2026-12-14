import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createEvaluator } from "../src/evaluator.js";

const validRequest = {
  topic: "JavaScript",
  difficulty: "beginner",
  question: "What is a closure in JavaScript?",
  candidateAnswer: "A closure is when a function is inside another function.",
};
const feedback = "Score: 4/10\nVerdict: Partially correct\nStrengths: Identifies nesting.\nMissing concepts: Lexical scope.\nImproved answer: A function retains access to its lexical environment.\nFollow-up: How can you use closures?";

async function startApp(t, evaluate) {
  const server = createApp(evaluate).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return async (body, raw = false) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/interview/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ? body : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

test("normalizes input and returns only the final response string", async (t) => {
  const received = [];
  const post = await startApp(t, async (input) => {
    received.push(input);
    return `  ${feedback}  `;
  });
  const padded = Object.fromEntries(Object.entries(validRequest).map(([key, value]) => [key, ` ${value} `]));
  const result = await post({ ...padded, extra: "unused field" });
  assert.deepEqual(received, [validRequest]);
  assert.deepEqual(result, { status: 200, body: { response: feedback } });
});

test("rejects invalid fields and JSON before invoking the evaluator", async (t) => {
  let calls = 0;
  const post = await startApp(t, async () => { calls += 1; return feedback; });
  const inputs = [null, [], "text", 123, {}];
  for (const field of Object.keys(validRequest)) {
    for (const value of [undefined, "", "   ", 123, null, [], {}]) {
      inputs.push({ ...validRequest, [field]: value });
    }
  }
  for (const input of inputs) {
    const result = await post(input);
    assert.equal(result.status, 400, JSON.stringify(input));
    assert.equal(typeof result.body.error, "string");
  }
  for (const raw of ['{"topic":', ""]) {
    assert.equal((await post(raw, true)).status, 400);
  }
  assert.equal((await post({ ...validRequest, candidateAnswer: "a".repeat(33000) })).status, 400);
  assert.equal(calls, 0);
});

test("returns a generic 502 for provider failures without leaking details", async (t) => {
  const evaluate = createEvaluator({ invoke: async () => { throw new Error("Private provider details"); } });
  const post = await startApp(t, evaluate);
  assert.deepEqual(await post(validRequest), {
    status: 502,
    body: { error: "The AI service could not evaluate the answer. Please try again." },
  });
});

test("returns 502 for empty or incomplete model feedback", async (t) => {
  for (const content of [undefined, null, "", "   ", [], "Score: 4/10", feedback.replace("4/10", "12/10")]) {
    const post = await startApp(t, createEvaluator({ invoke: async () => ({ content }) }));
    const result = await post(validRequest);
    assert.equal(result.status, 502);
    assert.equal(typeof result.body.error, "string");
  }
});
