import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../src/app.js";

const validRequest = {
  customerName: "Rahul",
  complaint: "I received a damaged product yesterday.",
  tone: "professional",
};

async function startApp(t, generateReply) {
  const server = createApp(generateReply).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return async (body, raw = false) => {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/support/reply`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: raw ? body : JSON.stringify(body),
      },
    );
    return { status: response.status, body: await response.json() };
  };
}

test("returns only trimmed final text and passes normalized input to the service", async (t) => {
  const received = [];
  const post = await startApp(t, async (input) => {
    received.push(input);
    return "  Replacement is available after verification.  ";
  });

  for (const tone of ["professional", "friendly", "apologetic"]) {
    const result = await post({ ...validRequest, customerName: " Rahul ", tone });
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, {
      response: "Replacement is available after verification.",
    });
    assert.deepEqual(received.at(-1), { ...validRequest, tone });
  }
});

test("rejects invalid requests before invoking the model", async (t) => {
  let calls = 0;
  const post = await startApp(t, async () => {
    calls += 1;
    return "Unexpected invocation";
  });
  const inputs = [null, [], "text", 123, {}];

  for (const field of ["customerName", "complaint", "tone"]) {
    for (const value of [undefined, "", "   ", 123, null, [], {}]) {
      inputs.push({ ...validRequest, [field]: value });
    }
  }
  inputs.push({ ...validRequest, tone: "angry" });

  for (const input of inputs) {
    const result = await post(input);
    assert.equal(result.status, 400, JSON.stringify(input));
    assert.equal(typeof result.body.error, "string");
  }

  for (const raw of ['{"complaint":', ""]) {
    assert.equal((await post(raw, true)).status, 400);
  }

  assert.equal(
    (await post({ ...validRequest, complaint: "a".repeat(17000) })).status,
    400,
  );
  assert.equal(calls, 0);
});

test("maps provider failure to a generic 502 without leaking provider details", async (t) => {
  const post = await startApp(t, async () => {
    throw new Error("private upstream details");
  });
  const result = await post(validRequest);
  assert.equal(result.status, 502);
  assert.deepEqual(result.body, {
    error: "The AI service could not generate a reply. Please try again.",
  });
});

test("rejects empty and non-text model output as upstream failures", async (t) => {
  for (const answer of [undefined, null, "", "  ", [], { text: "raw SDK object" }]) {
    const post = await startApp(t, async () => answer);
    const result = await post(validRequest);
    assert.equal(result.status, 502);
    assert.equal(typeof result.body.error, "string");
  }
});
