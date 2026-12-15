import { TavilySearch } from "@langchain/tavily";
import { llm } from "./llm.js";
import { customTools } from "./tools.js";
import { systemPrompt } from "./prompt.js";
import { buildAgent } from "./runtime.js";

const tavilyApiKey = process.env.TAVILY_API_KEY?.trim();
if (!tavilyApiKey || tavilyApiKey.startsWith("replace_with_")) throw new Error("Set TAVILY_API_KEY in .env");
export const searchTool = new TavilySearch({ tavilyApiKey, maxResults: 5, searchDepth: "basic", includeAnswer: false, includeRawContent: false });
export const agent = buildAgent(llm, [...customTools, searchTool], systemPrompt, false);
