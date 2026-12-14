import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalUrl, extractText, readSearchResults, validateResearch } from "../src/evidence.js";
import { response, source } from "../fixtures/research.js";

test("extracts only visible final text", () => {
  assert.equal(extractText({ content: "  final answer  " }), "final answer");
  assert.equal(extractText({ content: [
    { type: "reasoning", reasoning: "Private reasoning" },
    { type: "text", text: "Private thought", thought: true },
    { type: "text", text: "Final answer" },
    { type: "tool_use", text: "Tool metadata" },
  ] }), "Final answer");
  for (const message of [null, {}, { content: 123 }, { content: [] }]) assert.equal(extractText(message), "");
});

test("reads Tavily output from raw objects, JSON, or tool messages", () => {
  const result = { results: [source] };
  for (const output of [result, JSON.stringify(result), { content: JSON.stringify(result) }, { content: [{ type: "text", text: JSON.stringify(result) }] }]) {
    assert.deepEqual(readSearchResults(output), [source]);
  }
  assert.deepEqual(readSearchResults({ results: [{ url: source.url, content: "" }, { url: "javascript:alert(1)", content: "invalid" }] }), []);
});

test("rejects search errors and preserves a genuine empty result set", () => {
  for (const output of ["Search unavailable", { error: "Private details" }, {}, { status: "error", content: "error" }]) {
    assert.throws(() => readSearchResults(output));
  }
  assert.deepEqual(readSearchResults({ results: [] }), []);
  assert.equal(canonicalUrl("https://user:password@example.com"), null);
  assert.equal(canonicalUrl("https://example.com/#section"), "https://example.com/");
});

test("requires complete sections, four weeks, and retrieved citation URLs", () => {
  assert.equal(validateResearch(response, [source]), response);
  for (const changed of [
    response.replace("Week 4:", "Later:"),
    response.replace("Existing strengths:", "Strengths:"),
    response.replace("Sources:\n", "References:\n"),
    response.replace(source.url, "https://invented.example/jobs"),
    response.replace(source.url, source.url + "&invented=true"),
    response.replace(source.url, "No URLs available"),
    "",
  ]) assert.throws(() => validateResearch(changed, [source]));
  assert.throws(() => validateResearch(response, []));
});

test("rejects mismatched citations and requires explicit evidence limitations", () => {
  for (const changed of [
    response.replace("[1].", "[051b95-00]."),
    response.replace("[1].", "[2]."),
    response.replace("[1].", "[1, 2]."),
    response.replace("[1].", "[01]."),
    response.replaceAll("[1]", "[0]"),
    response.replace("[1].", "."),
    response.replace(/^Evidence limits:.*\n/m, ""),
    response + `\n[2] Duplicate source: ${source.url}`,
    response + `\n[1] Repeated number: ${source.url}`,
  ]) assert.throws(() => validateResearch(changed, [source]));
  const other = { ...source, url: "https://example.com/another-job" };
  const valid = response.replace("[1].", "[1, 2].") + `\n[2] Another offline source: ${other.url}`;
  assert.equal(validateResearch(valid, [source, other]), valid);
});
