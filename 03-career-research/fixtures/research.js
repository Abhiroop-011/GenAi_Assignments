export const profile = {
  targetRole: "Backend Developer",
  currentSkills: ["JavaScript", "Node.js"],
  experienceLevel: "Fresher",
  location: "India",
};

export const source = {
  title: "Fictional backend role used only in offline tests",
  url: "https://example.com/jobs/backend?location=India",
  content: "This fictional offline fixture lists Node.js, SQL, API testing, and Git as requirements.",
};

export const response = `Market requirements:
Evidence limits: This fictional offline source cannot establish current local hiring requirements.
The test source lists Node.js, SQL, API testing, and Git [1]. This is a small sample.
Existing strengths:
Your JavaScript and Node.js skills provide a starting point.
Skill gaps and priorities:
Prioritize SQL, API tests, and Git workflows.
Four-week roadmap:
Week 1: Practise SQL and build a small schema.
Week 2: Create an Express API with input validation.
Week 3: Write API tests and use Git branches.
Week 4: Deploy the project and document it.
Project recommendations:
Build a task API with SQL storage and integration tests.
Sources:
[1] ${source.title}: ${source.url}`;

export async function simulateSearch(callback, { result = { results: [source] }, runId = "search-1", error = false } = {}) {
  await callback.handleToolStart({ name: "tavily_search" }, { query: "Backend Developer fresher India requirements" }, runId);
  if (error) await callback.handleToolError(new Error("Private provider failure"), runId);
  else await callback.handleToolEnd({ content: JSON.stringify(result) }, runId);
}
