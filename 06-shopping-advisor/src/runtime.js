import { randomUUID } from "node:crypto";
import { createAgent, createMiddleware, modelCallLimitMiddleware, toolCallLimitMiddleware } from "langchain";
import { describeError } from "./errors.js";

export function textOf(message) {
  if (typeof message?.content === "string") return message.content.trim();
  if (!Array.isArray(message?.content)) return "";
  return message.content.filter(block => block?.type === "text" && typeof block.text === "string" && block.thought !== true).map(block => block.text).join("\n").trim();
}

export function toolData(output) {
  let data = output?.artifact ?? output?.content ?? output;
  if (Array.isArray(data)) data = textOf({ content: data });
  if (typeof data === "string") data = JSON.parse(data);
  if (output?.status === "error" || !data || typeof data !== "object" || data.error) throw new Error("Tool returned unusable data");
  return data;
}

export function buildAgent(model, tools, systemPrompt, requireTools = true) {
  const middleware = [];
  if (requireTools) middleware.push(createMiddleware({
    name: "RetrieveBeforeAnswering",
    wrapModelCall: (request, handler) => handler({ ...request, toolChoice: request.messages.some(message => message.type === "tool") ? "auto" : "required" }),
  }));
  middleware.push(toolCallLimitMiddleware({ runLimit: 8, exitBehavior: "error" }), modelCallLimitMiddleware({ runLimit: 7, exitBehavior: "error" }));
  return createAgent({ model, tools, systemPrompt, middleware });
}

export function logEvent(event) {
  console.log("[tool]", JSON.stringify(event));
}

export function createAssistant(agent, { requireTools = true, onTrace = logEvent } = {}) {
  return async prompt => {
    const requestId = randomUUID();
    const runs = new Map();
    const results = [];
    let failed = false;
    const emit = event => onTrace({ requestId, timestamp: new Date().toISOString(), ...event });
    const audit = {
      name: "ToolExecutionLog",
      awaitHandlers: true,
      handleToolStart(tool, input, runId, _parent, _tags, _metadata, runName) {
        let args = input;
        if (typeof args === "string") {
          try { args = JSON.parse(args); } catch { args = {}; }
        }
        const serializedName = tool.id?.at(-1);
        const name = runName ?? tool.name ?? tool.kwargs?.name ?? (serializedName === "TavilySearch" ? "tavily_search" : serializedName);
        runs.set(runId, name);
        emit({ event: "tool_start", tool: name, runId, input: args });
      },
      handleToolEnd(output, runId) {
        const name = runs.get(runId);
        if (!name) return;
        try {
          let data = toolData(output);
          if (name === "tavily_search") {
            if (!Array.isArray(data.results) || !data.results.length) throw new Error("No search evidence");
            data = { results: data.results.filter(item => typeof item.url === "string" && /^https?:\/\//.test(item.url) && typeof item.content === "string").map(({ title, url, content }) => ({ title, url, content })) };
            if (!data.results.length) throw new Error("No search evidence");
          }
          results.push({ tool: name, data });
          emit({ event: "tool_end", tool: name, runId, output: data });
        } catch {
          failed = true;
          emit({ event: "tool_error", tool: name, runId, reason: "Tool returned unusable data" });
        }
      },
      handleToolError(error, runId) {
        failed = true;
        emit({ event: "tool_error", tool: runs.get(runId), runId, ...describeError(error) });
      },
    };
    try {
      const result = await agent.invoke(
        { messages: [{ role: "user", content: JSON.stringify({ date: new Date().toISOString().slice(0, 10), prompt }) }] },
        { callbacks: [audit], signal: AbortSignal.timeout(90000), recursionLimit: 100 },
      );
      if (failed || requireTools && !results.length) throw new Error("No successful tool evidence");
      const final = result.messages?.at(-1);
      if ((final?.type ?? final?._getType?.()) !== "ai" || final.tool_calls?.length) throw new Error("No final AI answer");
      const response = textOf(final);
      if (!response) throw new Error("Empty answer");
      const searches = results.filter(item => item.tool === "tavily_search");
      const urls = [...response.matchAll(/https?:\/\/[^\s<>"\x60]+/g)].map(([url]) => url.replace(/[.,;!\])}]+$/, ""));
      if (searches.length) {
        const retrieved = new Set(searches.flatMap(item => item.data.results.map(source => source.url)));
        if (!urls.length || urls.some(url => !retrieved.has(url))) throw new Error("Missing or unverified search citation");
      }
      return response;
    } catch (error) {
      emit({ event: "agent_error", ...describeError(error) });
      throw error;
    }
  };
}
