import { TavilySearch } from "@langchain/tavily";
import { llm, tavilyApiKey } from "./llm.js";
import { buildCareerAgent } from "./build-agent.js";

export const searchTool = new TavilySearch({
  tavilyApiKey,
  maxResults: 5,
  topic: "general",
  searchDepth: "basic",
  includeAnswer: false,
  includeRawContent: false,
});

export const agent = buildCareerAgent(llm, searchTool);
