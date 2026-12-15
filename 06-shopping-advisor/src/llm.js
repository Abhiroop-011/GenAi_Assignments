import dotenv from "dotenv";
import { ChatGoogle } from "@langchain/google";

dotenv.config({ quiet: true });
export const model = process.env.GEMINI_MODEL?.trim();
const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey || apiKey.startsWith("replace_with_") || !model) throw new Error("Configure GEMINI_API_KEY and GEMINI_MODEL in .env");
export const llm = new ChatGoogle({ apiKey, model, temperature: 0.1, maxOutputTokens: 4096, maxRetries: 1 });
