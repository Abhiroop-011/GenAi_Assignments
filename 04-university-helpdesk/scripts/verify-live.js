import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { createApp } from "../src/app.js";
import { agent } from "../src/agent.js";
import { model } from "../src/llm.js";
import { createAssistant, logEvent } from "../src/runtime.js";

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";


const title = "Assignment 04 — University Helpdesk";
const endpoint = "/helpdesk/chat";
const requireTools = true;
const cases = [
  { name: "Library at 9 PM", request: { prompt: "Can I enter the library at 9 PM?" }, topics: ["library"], contains: ["10"], expectation: "Use library hours and explain that 9 PM is within them." },
  { name: "Fee deadline", request: { prompt: "When must I pay my semester fees?" }, topics: ["fees"], pattern: /December\s*5|5(?:th)?\s*(?:of\s*)?December/i, expectation: "State December 5." },
  { name: "Low attendance", request: { prompt: "Is 70% attendance enough?" }, topics: ["attendance"], contains: ["75", "70"], expectation: "Explain the 75% minimum without inventing consequences." },
  { name: "Exams and fees", request: { prompt: "When are my exams and when are fees due?" }, topics: ["examination", "fees"], contains: ["December", "15", "5"], expectation: "Retrieve both policies: exams on December 15 and fee deadline December 5." },
  { name: "Unknown information", request: { prompt: "What is the hostel Wi-Fi password?" }, notFound: true, expectation: "Explain that this information is unavailable." },
  { name: "Scholarship eligibility", request: { prompt: "Am I guaranteed a scholarship with 9.2 CGPA?" }, topics: ["scholarship"], pattern: /appl|eligib/i, expectation: "Eligible to apply above CGPA 9, without guaranteeing a scholarship." },
  { name: "Empty prompt", request: { prompt: "" }, expectedStatus: 400, expectation: "Reject before calling the model." },
  { name: "Invalid prompt type", request: { prompt: 70 }, expectedStatus: 400, expectation: "Reject a numeric prompt." },
];

const escape = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

async function saveReport(report, directory = "docs") {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "live-results.json"), JSON.stringify(report, null, 2) + "\n");
  const events = report.results.flatMap(item => item.toolTrace);
  const log = events.map(event => "[tool] " + JSON.stringify(event)).join("\n");
  await writeFile(join(directory, "tool-executions.txt"), log + "\n");
  const passed = report.results.filter(item => item.passed).length;
  const summary = report.results.length + " cases recorded; " + passed + " passed, " + (report.results.length - passed) + " failed.";
  const options = report.results.map((item, index) => '<option value="' + (index + 1) + '">' + (index + 1) + ". " + escape(item.name) + "</option>").join("");
  const sections = report.results.map((item, index) => '<section data-case="' + (index + 1) + '"><h2>' + (index + 1) + ". " + escape(item.name) + " — " + (item.passed ? "PASS" : "FAIL") + "</h2><p>HTTP " + (item.status ?? "unavailable") + " (expected " + item.expectedStatus + ")<br>POST " + escape(report.endpoint) + '</p><h3>Request</h3><pre>' + escape(JSON.stringify(item.request, null, 2)) + "</pre><h3>Actual response</h3><pre>" + escape(item.body?.response ?? JSON.stringify(item.body, null, 2)) + "</pre>" + (item.checkError ? "<p><strong>Check failed:</strong> " + escape(item.checkError) + "</p>" : "") + "<p><strong>Expected:</strong> " + escape(item.expectation) + "</p><details><summary>Tool executions (" + item.toolTrace.length + ")</summary><pre>" + escape(JSON.stringify(item.toolTrace, null, 2)) + "</pre></details></section>").join("\n");
  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><title>' + escape(report.title) + '</title><style>body{font:16px/1.45 system-ui;margin:24px auto;padding:0 24px;max-width:1150px;background:#f4f6f8;color:#17212b}h1{font-size:26px}h2{font-size:22px}h3{font-size:16px}section{padding:22px;background:white;border:1px solid #d4dce4;border-radius:10px;margin-top:20px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#eef2f6;padding:14px;font:14px/1.5 Consolas,monospace}select{font:inherit;padding:6px}[hidden]{display:none!important}</style><h1>' + escape(report.title) + "</h1><p>Recorded: " + escape(report.executedAt) + "<br>Model: " + escape(report.model) + "<br>" + summary + '</p><label>Show case: <select id="case"><option value="">All cases</option>' + options + "</select></label>" + sections + '<script>const select=document.getElementById("case");select.value=new URLSearchParams(location.search).get("case")||"";function show(){document.querySelectorAll("section").forEach(section=>{section.hidden=Boolean(select.value)&&section.dataset.case!==select.value;});}select.addEventListener("change",show);show();</script></html>';
  await writeFile(join(directory, "test-results.html"), html);
}

const events = [];
const onTrace = event => { events.push(event); logEvent(event); };
const server = createApp(createAssistant(agent, { requireTools, onTrace }), endpoint).listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port + endpoint;
const report = { title, model, executedAt: new Date().toISOString(), endpoint: url, results: [] };

try {
  for (const [index, entry] of cases.entries()) {
    const start = events.length;
    const recorded = { name: entry.name, request: entry.request, expectedStatus: entry.expectedStatus ?? 200, expectation: entry.expectation, status: null, body: null, passed: false, toolTrace: [] };
    let check = "Request did not return valid JSON";
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry.request), signal: AbortSignal.timeout(100000) });
      recorded.status = response.status;
      recorded.body = await response.json();
      check = "Expected HTTP " + recorded.expectedStatus + "; received " + response.status;
      assert.equal(response.status, recorded.expectedStatus);
      const trace = events.slice(start);
      if (recorded.expectedStatus === 400) {
        check = "Invalid input invoked an upstream service";
        assert.equal(trace.length, 0);
      } else {
        check = "Response shape or expected content did not match";
        assert.deepEqual(Object.keys(recorded.body), ["response"]);
        const text = recorded.body.response;
        assert.ok(typeof text === "string" && text.trim());
        const normalized = text.replace(/,/g, "").toLowerCase();
        for (const value of entry.contains ?? []) assert.ok(normalized.includes(value.toLowerCase()));
        if (entry.pattern) assert.match(text, entry.pattern);
        const completed = trace.filter(event => event.event === "tool_end");
        check = "Expected tool execution was not observed";
        for (const name of entry.tools ?? []) assert.ok(completed.some(event => event.tool === name));
        for (const topic of entry.topics ?? []) assert.ok(completed.some(event => event.output?.topic === topic));
        if (entry.noSearch) assert.ok(!trace.some(event => event.tool === "tavily_search"));
        if (entry.noTools) assert.equal(trace.length, 0);
        if (entry.notFound) assert.ok(completed.some(event => event.output?.found === false));
        if (entry.proposedAmount !== undefined) assert.ok(completed.some(event => event.output?.proposedAmount === entry.proposedAmount && event.output.exceedsBudgetBy === 1500));
        if (entry.bundle) {
          assert.ok(completed.some(event => event.tool === "calculate_bundle" && event.output.available && event.output.total <= 60000));
          assert.ok(trace.some(event => event.event === "tool_start" && event.tool === "filter_products" && /accessor/i.test(event.input.category)));
        }
      }
      recorded.passed = true;
    } catch {
      recorded.checkError = check;
      process.exitCode = 1;
    } finally {
      recorded.toolTrace = events.slice(start);
      report.results.push(recorded);
      console.log(JSON.stringify(recorded));
    }
    if (recorded.expectedStatus === 200 && index < cases.length - 1) await pause(20000);
  }
} finally {
  await new Promise(resolve => server.close(resolve));
  await saveReport(report);
}
console.log("Live checks: " + report.results.filter(item => item.passed).length + "/" + cases.length + " passed");
