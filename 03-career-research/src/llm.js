import dotenv from "dotenv";
import { ChatGoogle } from "@langchain/google";

dotenv.config({ quiet: true });

const apiKey = process.env.GEMINI_API_KEY?.trim();
export const model = process.env.GEMINI_MODEL?.trim();
export const tavilyApiKey = process.env.TAVILY_API_KEY?.trim();

if (!apiKey || apiKey.startsWith("replace_with_")) {
  throw new Error("Set GEMINI_API_KEY in .env");
}
if (!model) {
  throw new Error("Set GEMINI_MODEL in .env");
}
if (!tavilyApiKey || tavilyApiKey.startsWith("replace_with_")) {
  throw new Error("Set TAVILY_API_KEY in .env");
}

export const llm = new ChatGoogle({
  apiKey,
  model,
  temperature: 0.2,
  maxOutputTokens: 8192,
  maxRetries: 0,
});
