import { randomUUID } from "node:crypto";
import { extractText, readSearchResults, validateResearch } from "./evidence.js";
import { describeError } from "./errors.js";

export function logToolEvent(event) {
  const { results, ...summary } = event;
  console.log("[tool]", JSON.stringify(summary));
}

export function createResearcher(agent, toolName, { onTrace = logToolEvent } = {}) {
  return async (profile) => {
    const requestId = randomUUID();
    const runs = new Map();
    const sources = [];
    let failed = false;
    const emit = (event) => onTrace({ requestId, tool: toolName, timestamp: new Date().toISOString(), ...event });
    const audit = {
      name: "CareerSearchAudit",
      awaitHandlers: true,
      handleToolStart(_tool, input, runId) {
        let arguments_ = input;
        if (typeof arguments_ === "string") {
          try { arguments_ = JSON.parse(arguments_); } catch { arguments_ = {}; }
        }
        const query = typeof arguments_?.query === "string" ? arguments_.query : "";
        runs.set(runId, { query });
        emit({ event: "tool_start", runId, query });
      },
      handleToolEnd(output, runId) {
        if (!runs.has(runId)) return;
        try {
          const results = readSearchResults(output);
          sources.push(...results);
          emit({ event: "tool_end", runId, query: runs.get(runId).query, resultCount: results.length, urls: results.map((result) => result.url), results });
        } catch {
          failed = true;
          emit({ event: "tool_error", runId, reason: "Search returned unusable evidence" });
        }
      },
      handleToolError(error, runId) {
        failed = true;
        emit({ event: "tool_error", runId, ...describeError(error) });
      },
    };

    let stage = "agent_execution";
    try {
      const result = await agent.invoke(
        { messages: [{ role: "user", content: JSON.stringify({ researchDate: new Date().toISOString().slice(0, 10), profile }) }] },
        { callbacks: [audit], signal: AbortSignal.timeout(90000), recursionLimit: 20 },
      );

      stage = "answer_validation";
      if (failed || !runs.size || !sources.length) {
        throw new Error("No verified search evidence is available");
      }
      const finalMessage = result.messages?.at(-1);
      const messageType = finalMessage?.type ?? finalMessage?._getType?.();
      if (messageType !== "ai" || finalMessage.tool_calls?.length) {
        throw new Error("The agent did not return a final AI answer");
      }
      const response = extractText(finalMessage);
      if (!response) throw new Error("The agent returned an empty answer");
      return validateResearch(response, sources);
    } catch (error) {
      const details = describeError(error);
      if (stage === "answer_validation") details.reason = "Final answer failed evidence or format checks";
      emit({ event: "agent_error", stage, searchStarted: runs.size > 0, ...details });
      throw error;
    }
  };
}
