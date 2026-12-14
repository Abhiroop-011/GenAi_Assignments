import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { universityInformation } from "./data.js";

export function lookupUniversity(topic, data = universityInformation) {
  const normalized = topic.trim().toLowerCase();
  const aliases = { exam: "examination", exams: "examination", examinations: "examination", fee: "fees", assignment: "assignments", scholarships: "scholarship" };
  const key = aliases[normalized] ?? normalized;
  const match = data.find(item => item.topic.toLowerCase() === key);
  return match ? { found: true, ...match } : { found: false, topic: key, message: "No university information is available for this topic." };
}

export const universityTool = tool(async ({ topic }) => lookupUniversity(topic), {
  name: "get_university_information",
  description: "Look up one university topic: attendance, examination, fees, library, assignments, or scholarship. For multiple topics call separately. Unknown topics return not found.",
  schema: z.object({ topic: z.string().trim().min(1).describe("University topic to look up") }),
});
export const tools = [universityTool];
