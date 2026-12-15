import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { createApp } from "../src/app.js";
import { agent } from "../src/agent.js";
import { model } from "../src/llm.js";
import { createAssistant, logEvent } from "../src/runtime.js";

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";


const title = "Assignment 05 — Smart Expense Assistant";
const endpoint = "/expenses/chat";
const requireTools = true;
const cases = [
  { name: "Total spending", request: { prompt: "How much have I spent this month?" }, tools: ["get_total_expenses"], contains: ["13500"], expectation: "Report INR 13,500 from the total tool." },
  { name: "Food spending", request: { prompt: "How much did I spend on food?" }, tools: ["get_category_expenses"], contains: ["2200"], expectation: "Report INR 2,200 for food." },
  { name: "Highest category", request: { prompt: "Which category is my highest spending?" }, tools: ["get_expense_breakdown"], contains: ["shopping", "5500"], expectation: "Shopping is highest at INR 5,500." },
  { name: "Remaining budget", request: { prompt: "How much budget remains?" }, tools: ["get_budget_status"], contains: ["6500"], expectation: "Report INR 6,500 remaining." },
  { name: "Proposed purchase", request: { prompt: "Can I spend another INR 8000?" }, tools: ["get_budget_status"], contains: ["1500"], proposedAmount: 8000, expectation: "Use JavaScript to calculate that this exceeds the budget by INR 1,500." },
  { name: "Savings suggestions", request: { prompt: "How can I reduce expenses?" }, tools: ["get_expense_breakdown"], contains: ["shopping"], expectation: "Ground suggestions in the actual breakdown." },
  { name: "Unknown category", request: { prompt: "How much did I spend on rent?" }, tools: ["get_category_expenses"], notFound: true, expectation: "Say rent is not a recorded category." },
  { name: "Combined question", request: { prompt: "Where am I spending the most, and how much budget is left?" }, tools: ["get_expense_breakdown", "get_budget_status"], contains: ["5500", "6500"], expectation: "Use multiple tools for shopping spending and the remaining budget." },
  { name: "Missing prompt", request: {}, expectedStatus: 400, expectation: "Reject before calling the model." },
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
