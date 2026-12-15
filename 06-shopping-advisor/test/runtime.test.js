import assert from "node:assert/strict";
import { test } from "node:test";
import { AIMessage } from "@langchain/core/messages";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { TavilySearch } from "@langchain/tavily";
import { buildAgent, createAssistant, textOf, toolData } from "../src/runtime.js";
import { customTools } from "../src/tools.js";

class ScriptedModel extends BaseChatModel {
  constructor({ name = "lookup", args = { topic: "test" }, response = "The tool returned 42." } = {}) { super({}); this.calls = 0; this.choices = []; this.toolName = name; this.toolArgs = args; this.response = response; }
  _llmType() { return "offline-scripted-model"; }
  bindTools(_tools, options) { this.choices.push(options?.tool_choice); return this; }
  async _generate(messages) {
    this.calls++;
    const message = messages.some(item => item.type === "tool") ? new AIMessage(this.response)
      : new AIMessage({ content: "", tool_calls: [{ name: this.toolName, args: this.toolArgs, id: "call-1", type: "tool_call" }] });
    return { generations: [{ message, text: typeof message.content === "string" ? message.content : "" }] };
  }
}

test("a real LangChain agent executes and logs a registered tool", async () => {
  const model = new ScriptedModel();
  const events = [];
  const lookup = tool(async ({ topic }) => ({ found: true, topic, value: 42 }), { name: "lookup", description: "Offline lookup", schema: z.object({ topic: z.string() }) });
  const answer = createAssistant(buildAgent(model, [lookup], "Use lookup before answering."), { onTrace: event => events.push(event) });
  assert.equal(await answer("Look up test"), "The tool returned 42.");
  assert.deepEqual(events.map(event => event.event), ["tool_start", "tool_end"]);
  assert.equal(events[1].output.value, 42);
  assert.equal(events[0].requestId, events[1].requestId);
  assert.deepEqual(model.choices, ["required", "auto"]);
});

test("tool failure cannot turn into a successful answer", async () => {
  const events = [];
  const lookup = tool(async () => { throw new Error("Private failure"); }, { name: "lookup", description: "Offline failure", schema: z.object({ topic: z.string() }) });
  const answer = createAssistant(buildAgent(new ScriptedModel(), [lookup], "Use lookup."), { onTrace: event => events.push(event) });
  await assert.rejects(answer("Look up test"));
  assert.ok(events.some(event => event.event === "tool_error"));
  assert.equal(JSON.stringify(events).includes("Private failure"), false);
});

test("multi-step bundle requests complete within the configured agent limits", async () => {
  const steps = [
    { name: "filter_products", args: { category: "laptop", maxPrice: 60000 } },
    { name: "filter_products", args: { category: "accessories", maxPrice: 60000 } },
    { name: "check_stock", args: { productName: "ASUS Vivobook" } },
    { name: "check_stock", args: { productName: "Logitech Mouse" } },
    { name: "check_stock", args: { productName: "Mechanical Keyboard" } },
    { name: "calculate_bundle", args: { items: [{ productName: "ASUS Vivobook", quantity: 1 }, { productName: "Logitech Mouse", quantity: 1 }, { productName: "Mechanical Keyboard", quantity: 1 }], maxPrice: 60000 } },
  ];
  class BundleModel extends ScriptedModel {
    async _generate(messages) {
      const index = messages.filter(message => message.type === "tool").length;
      const message = index < steps.length
        ? new AIMessage({ content: "", tool_calls: [{ ...steps[index], id: "step-" + index, type: "tool_call" }] })
        : new AIMessage("The bundle costs INR 60000 and is in stock.");
      return { generations: [{ message, text: message.content }] };
    }
  }
  const events = [];
  const answer = createAssistant(buildAgent(new BundleModel(), customTools, "Use the catalogue.", false), { requireTools: false, onTrace: event => events.push(event) });
  assert.equal(await answer("Choose a bundle"), "The bundle costs INR 60000 and is in stock.");
  const completed = events.filter(event => event.event === "tool_end");
  assert.deepEqual(completed.map(event => event.tool), steps.map(step => step.name));
  assert.equal(completed.at(-1).output.total, 60000);
  assert.equal(completed.at(-1).output.available, true);
});

test("Tavily callbacks retain search evidence and enforce retrieved citations", async () => {
  const url = "https://example.com/offer";
  for (const response of ["Source: " + url, "Source: https://invented.example/offer"]) {
    const search = new TavilySearch({ tavilyApiKey: "test-key" });
    search._call = async () => JSON.stringify({ results: [{ title: "Example offer", url, content: "Test product listing" }] });
    const model = new ScriptedModel({ name: search.name, args: { query: "Example product" }, response });
    const events = [];
    const answer = createAssistant(buildAgent(model, [search], "Search before answering.", false), { requireTools: false, onTrace: event => events.push(event) });
    if (response.endsWith(url)) assert.equal(await answer("Compare prices"), response);
    else await assert.rejects(answer("Compare prices"), /unverified search citation/);
    assert.equal(events[0].tool, "tavily_search");
    assert.equal(events[1].tool, "tavily_search");
    assert.equal(events[1].output.results[0].url, url);
  }
});

test("tool-required assistants reject unsupported answers; general answers can be allowed", async () => {
  const agent = { invoke: async () => ({ messages: [{ type: "ai", content: "General explanation" }] }) };
  await assert.rejects(createAssistant(agent, { onTrace() {} })("Question"));
  assert.equal(await createAssistant(agent, { requireTools: false, onTrace() {} })("Question"), "General explanation");
});

test("rejects empty, unfinished and non-AI final messages", async () => {
  for (const message of [{ type: "tool", content: "Data" }, { type: "ai", content: "" }, { type: "ai", content: "Partial", tool_calls: [{ name: "lookup" }] }]) {
    await assert.rejects(createAssistant({ invoke: async () => ({ messages: [message] }) }, { requireTools: false, onTrace() {} })("Question"));
  }
  assert.equal(textOf({ content: [{ type: "text", text: "Hidden", thought: true }, { type: "reasoning", text: "Hidden" }, { type: "text", text: "Visible" }] }), "Visible");
  assert.throws(() => toolData({ error: "Unavailable" }));
});

test("web answers require URLs retrieved in the same request", async () => {
  const url = "https://example.com/offer";
  const makeAgent = response => ({ invoke: async (_input, { callbacks }) => {
    const audit = callbacks[0];
    await audit.handleToolStart({ name: "tavily_search" }, { query: "Example" }, "search-1");
    await audit.handleToolEnd({ results: [{ title: "Offline source", url, content: "Fictional test evidence" }] }, "search-1");
    return { messages: [{ type: "ai", content: response }] };
  } });
  assert.equal(await createAssistant(makeAgent("Source: " + url), { onTrace() {} })("Question"), "Source: " + url);
  for (const response of ["No source given", "Source: https://invented.example/offer"]) {
    await assert.rejects(createAssistant(makeAgent(response), { onTrace() {} })("Question"));
  }
});
