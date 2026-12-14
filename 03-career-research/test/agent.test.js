import assert from "node:assert/strict";
import { test } from "node:test";
import { AIMessage } from "@langchain/core/messages";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { tool } from "@langchain/core/tools";
import { buildCareerAgent } from "../src/build-agent.js";
import { createResearcher } from "../src/research.js";
import { profile, response, source } from "../fixtures/research.js";

class ScriptedModel extends BaseChatModel {
  constructor(alwaysSearch = false) {
    super({});
    this.alwaysSearch = alwaysSearch;
    this.choices = [];
    this.calls = 0;
  }
  _llmType() { return "offline-scripted-model"; }
  bindTools(_tools, options) { this.choices.push(options?.tool_choice); return this; }
  async _generate(messages) {
    this.calls += 1;
    const searched = messages.some((message) => message.type === "tool");
    const message = searched && !this.alwaysSearch
      ? new AIMessage(response)
      : new AIMessage({ content: "", tool_calls: [{ name: "tavily_search", args: { query: "Backend Developer fresher India requirements" }, id: `call-${this.calls}`, type: "tool_call" }] });
    return { generations: [{ message, text: typeof message.content === "string" ? message.content : "" }] };
  }
}

function searchTool(callback) {
  return tool(callback, {
    name: "tavily_search",
    description: "Offline replacement for a search API. Never contacts Tavily.",
    schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
  });
}

test("real createAgent loop executes a search tool, audits it, and returns final text", async () => {
  const model = new ScriptedModel();
  const events = [];
  const queries = [];
  const search = searchTool(async ({ query }) => { queries.push(query); return JSON.stringify({ results: [source] }); });
  const agent = buildCareerAgent(model, search);
  const analyze = createResearcher(agent, search.name, { onTrace: (event) => events.push(event) });
  assert.equal(await analyze(profile), response);
  assert.equal(queries.length, 1);
  assert.deepEqual(events.map((event) => event.event), ["tool_start", "tool_end"]);
  assert.deepEqual(model.choices, ["required", "auto"]);
});

test("agent cannot execute more than three search calls", async () => {
  let executions = 0;
  const search = searchTool(async () => { executions += 1; return JSON.stringify({ results: [source] }); });
  const analyze = createResearcher(buildCareerAgent(new ScriptedModel(true), search), search.name, { onTrace() {} });
  await assert.rejects(analyze(profile));
  assert.equal(executions, 3);
});

test("a failing tool in the real agent loop does not become a successful answer", async () => {
  const events = [];
  const search = searchTool(async () => { throw new Error("Offline simulated search outage"); });
  const analyze = createResearcher(buildCareerAgent(new ScriptedModel(), search), search.name, { onTrace: (event) => events.push(event) });
  await assert.rejects(analyze(profile));
  assert.ok(events.some((event) => event.event === "tool_error"));
});
