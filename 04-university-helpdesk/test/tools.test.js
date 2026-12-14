import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupUniversity, universityTool } from "../src/tools.js";
import { toolData } from "../src/runtime.js";

test("looks up all university policies with normalized topics", () => {
  const expected = { attendance: "75%", examination: "December 15", fees: "December 5", library: "8 AM to 10 PM", assignments: "10% per day", scholarship: "CGPA above 9" };
  for (const [topic, text] of Object.entries(expected)) {
    const result = lookupUniversity(" " + topic.toUpperCase() + " ");
    assert.equal(result.found, true);
    assert.ok(result.information.includes(text));
  }
  assert.equal(lookupUniversity("exams").topic, "examination");
  assert.equal(lookupUniversity("hostel Wi-Fi").found, false);
});

test("tool schema rejects invalid input and returns explicit not-found results", async () => {
  for (const topic of [12, "", " ", null]) await assert.rejects(universityTool.invoke({ topic }));
  assert.equal(toolData(await universityTool.invoke({ topic: "library" })).found, true);
  assert.equal(toolData(await universityTool.invoke({ topic: "hostel" })).found, false);
});

test("lookup follows supplied data rather than a fixed model response", () => {
  assert.equal(lookupUniversity("library", [{ topic: "library", information: "Closed today." }]).information, "Closed today.");
});
