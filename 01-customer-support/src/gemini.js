import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config({ quiet: true });

const apiKey = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL?.trim();

if (!apiKey || apiKey === "replace_with_your_api_key") {
  throw new Error("Set GEMINI_API_KEY in .env");
}

if (!model) {
  throw new Error("Set GEMINI_MODEL in .env");
}

export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    timeout: 30000,
  },
});

export { model };
