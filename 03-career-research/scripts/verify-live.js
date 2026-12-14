import { once } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import { tool } from "@langchain/core/tools";
import { createApp } from "../src/app.js";
import { agent, searchTool } from "../src/agent.js";
import { llm, model } from "../src/llm.js";
import { buildCareerAgent } from "../src/build-agent.js";
import { createResearcher, logToolEvent } from "../src/research.js";
import { runLiveCases } from "./live-checks.js";

const backend = { targetRole: "Backend Developer", currentSkills: ["JavaScript", "Node.js", "Express", "MongoDB"], experienceLevel: "Fresher", location: "India" };
const cases = [
  { name: "Frontend role with React", request: { targetRole: "Frontend Developer", currentSkills: ["HTML", "CSS", "JavaScript", "React"], experienceLevel: "Fresher", location: "India" }, expectedStatus: 200, expectation: "Search for frontend roles in India, recognize React skills, and provide a frontend-specific four-week plan." },
  { name: "Backend role with Node.js", request: backend, expectedStatus: 200, expectation: "Use backend research relevant to India, recognize existing skills, and prioritize gaps rather than repeating known basics." },
  { name: "AI beginner with no skills", request: { targetRole: "AI Engineer", currentSkills: [], experienceLevel: "Beginner", location: "India" }, expectedStatus: 200, expectation: "Accept an empty skills array; provide a realistic beginner plan without inventing existing AI knowledge or promising job readiness in four weeks." },
  { name: "Different target location", request: { ...backend, location: "Germany" }, expectedStatus: 200, expectation: "Research Germany-specific requirements and disclose any weak geographic evidence." },
  { name: "Data analyst profile", request: { targetRole: "Data Analyst", currentSkills: ["Excel", "SQL"], experienceLevel: "Fresher", location: "India" }, expectedStatus: 200, expectation: "Recognize Excel and SQL; suggest relevant analytics gaps, projects, and a four-week roadmap grounded in retrieved evidence." },
  { name: "Missing target role", request: { currentSkills: [], experienceLevel: "Fresher", location: "India" }, expectedStatus: 400, expectation: "Reject before calling Gemini or Tavily." },
  { name: "Invalid skills type", request: { ...backend, currentSkills: "JavaScript, Node.js" }, expectedStatus: 400, expectation: "Reject a string where an array is required, without calling any upstream service." },
  { name: "Non-string skill", request: { ...backend, currentSkills: ["JavaScript", 123] }, expectedStatus: 400, expectation: "Reject a non-string array member before any model or search invocation." },
  { name: "Blank location", request: { ...backend, location: "   " }, expectedStatus: 400, expectation: "Reject the blank location before any model or search invocation." },
  { name: "Simulated search outage", request: backend, expectedStatus: 502, simulatedFailure: true, expectation: "A deliberately failing replacement search tool must produce a clear 502, without fabricated market advice. This case is fault-injected, not a real Tavily outage." },
];

const events = [];
const onTrace = (event) => { events.push(event); logToolEvent(event); };
const failedSearch = tool(async () => { throw new Error("Deliberate test-only search outage"); }, {
  name: searchTool.name,
  description: searchTool.description,
  schema: searchTool.schema,
});
const servers = [];
async function listen(analyze) {
  const server = createApp(analyze).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  return `http://127.0.0.1:${server.address().port}/career/analyze`;
}
const report = { executedAt: new Date().toISOString(), model, results: [] };

try {
  const endpoint = await listen(createResearcher(agent, searchTool.name, { onTrace }));
  const failureEndpoint = await listen(createResearcher(buildCareerAgent(llm, failedSearch), failedSearch.name, { onTrace }));
  const passed = await runLiveCases({ cases, endpoint, failureEndpoint, events, report, onResult: (entry) => console.log(JSON.stringify(entry)) });
  const passedCount = report.results.filter((entry) => entry.passed).length;
  console.log(`Live checks complete: ${passedCount}/${cases.length} passed. Report: docs/test-results.html`);
  if (!passed) process.exitCode = 1;
} catch {
  console.error("Live checks could not finish because of a test runner error. Review the saved report and tool logs.");
  process.exitCode = 1;
} finally {
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  await mkdir(new URL("../docs/", import.meta.url), { recursive: true });
  await writeFile(new URL("../docs/live-results.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
  await writeFile(new URL("../docs/search-evidence.json", import.meta.url), JSON.stringify({ executedAt: report.executedAt, events }, null, 2) + "\n");
  const log = events.map(({ results, ...summary }) => "[tool] " + JSON.stringify(summary)).join("\n");
  await writeFile(new URL("../docs/tool-executions.txt", import.meta.url), log + "\n");
  const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const passedCount = report.results.filter((entry) => entry.passed).length;
  const options = report.results.map((entry, index) => `<option value="${index + 1}">${index + 1}. ${entry.passed ? "PASS" : "FAIL"} - ${escape(entry.name)}</option>`).join("");
  const sections = report.results.map((entry, index) => `<section data-case="${index + 1}"><h2>${index + 1}. ${escape(entry.name)} - ${entry.passed ? "PASS" : "FAIL"}</h2><p>${entry.status === null ? "No HTTP response received" : `HTTP ${entry.status}`} (expected ${entry.expectedStatus})<br>${entry.simulatedFailure ? "FAULT-INJECTED: replacement search tool deliberately fails; no Tavily search in this case." : "Actual request to the career endpoint."}<br>POST ${escape(entry.endpoint)}</p>${entry.checkError ? `<p><strong>Check failed:</strong> ${escape(entry.checkError)}</p>` : ""}<h3>Request</h3><pre>${escape(JSON.stringify(entry.request, null, 2))}</pre><h3>${typeof entry.body?.response === "string" ? "Actual response.response" : "Actual error response"}</h3><pre>${escape(entry.body?.response ?? (entry.body === null ? "No readable JSON response was received." : JSON.stringify(entry.body, null, 2)))}</pre><p><strong>Expected behaviour:</strong> ${escape(entry.expectation)}</p><details><summary>Recorded execution events (${entry.toolTrace.length})</summary><pre>${escape(JSON.stringify(entry.toolTrace, null, 2))}</pre></details></section>`).join("\n");
  const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Assignment 03 - Actual API responses</title>
<style>body{font:16px/1.4 system-ui;margin:24px auto;max-width:1200px;padding:0 24px;color:#17212b;background:#f4f6f8}h1{font-size:26px}h2{font-size:22px}h3{font-size:16px}section{background:white;padding:20px;border:1px solid #d4dce4;border-radius:10px;margin:20px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#eef2f6;padding:12px;font:14px/1.45 Consolas,monospace}p{overflow-wrap:anywhere}select{font:inherit;padding:6px}</style>
<h1>Assignment 03 - Actual API responses</h1><p>Recorded: ${escape(report.executedAt)}<br>Model: ${escape(model)}<br>${report.results.length}/${cases.length} cases recorded; ${passedCount} passed, ${report.results.length - passedCount} failed.</p><p>Career research uses Gemini and Tavily. The final outage test is explicitly simulated. Review source relevance and factual support separately from URL provenance.</p>
<label>Show case: <select id="case"><option value="">All cases</option>${options}</select></label>
${sections}
<script>const selector=document.getElementById('case');selector.value=new URLSearchParams(location.search).get('case')||'';function showCase(){document.querySelectorAll('section').forEach(section=>{section.hidden=Boolean(selector.value)&&section.dataset.case!==selector.value;});}selector.addEventListener('change',showCase);showCase();</script></html>`;
  await writeFile(new URL("../docs/test-results.html", import.meta.url), html);
}
