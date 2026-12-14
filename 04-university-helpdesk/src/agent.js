import { llm } from "./llm.js";
import { tools } from "./tools.js";
import { systemPrompt } from "./prompt.js";
import { buildAgent } from "./runtime.js";

export const agent = buildAgent(llm, tools, systemPrompt);
