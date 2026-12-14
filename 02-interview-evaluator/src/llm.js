import dotenv from "dotenv";
import { ChatGoogle } from "@langchain/google";

dotenv.config({ quiet: true });

const apiKey = process.env.GEMINI_API_KEY?.trim();
export const model = process.env.GEMINI_MODEL?.trim();

if (!apiKey || apiKey === "replace_with_your_api_key") {
  throw new Error("Set GEMINI_API_KEY in .env");
}

if (!model) {
  throw new Error("Set GEMINI_MODEL in .env");
}

export const llm = new ChatGoogle({
  apiKey,
  model,
  temperature: 0.2,
  maxOutputTokens: 4096,
  maxRetries: 0,
});
