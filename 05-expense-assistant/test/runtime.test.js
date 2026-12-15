import assert from "node:assert/strict";
import { test } from "node:test";
import { AIMessage } from "@langchain/core/messages";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { buildAgent, createAssistant, textOf, toolData } from "../src/runtime.js";

class ScriptedModel extends BaseChatModel {
  constructor() { super({}); this.calls = 0; this.choices = []; }
  _llmType() { return "offline-scripted-model"; }
  bindTools(_tools, options) { this.choices.push(options?.tool_choice); return this; }
  async _generate(messages) {
    this.calls++;
    const message = messages.some(item => item.type === "tool") ? new AIMessage("The tool returned 42.")
      : new AIMessage({ content: "", tool_calls: [{ name: "lookup", args: { topic: "test" }, id: "call-1", type: "tool_call" }] });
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
