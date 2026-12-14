# Assignment 03 — AI Career Research Assistant

A search-enabled LangChain agent that researches current role requirements, compares them with a student's skills and location, and creates a practical four-week learning roadmap.

## Problem and approach

Students need current, location-relevant evidence about software careers. Gemini interprets the profile and writes the advice; Tavily retrieves web evidence. The agent decides the search queries and may refine them. The server checks that search actually executed and that final source URLs came from its results.

`POST request → validate profile → agent selects Tavily search → tool results → final AI answer → evidence and format checks → JSON response`

The answer includes market requirements, existing strengths, skill gaps and priorities, a four-week roadmap, project recommendations, and retrieved source URLs. There is no frontend, database, RAG, embeddings, or persistent memory. No separate LangGraph implementation is needed; LangChain's agent manages its own runtime.

## Credentials and cost

Reuse the Gemini API key and model from the earlier assignments. One additional key is required:

1. Sign in or create an account at [Tavily](https://app.tavily.com).
2. Copy an API key from the dashboard, or create a development key.
3. Paste it into `TAVILY_API_KEY` in the local `.env` file.

At the time of setup, Tavily's free Researcher plan includes 1,000 credits per month with no credit card required. Basic search uses one credit; advanced search uses two. Limits and prices can change: see [Tavily pricing](https://www.tavily.com/pricing) and [billing guidance](https://help.tavily.com/articles/8298987937-billing-credits-usage-limits). An agent can make several model and search calls per request, so this consumes more quota than a single model invocation.

Gemini usage still follows the project's own quota/pricing. No LangSmith credential is required. Keep real keys only in `.env`, never in screenshots, requests, or Git.

## Setup and run

Use Node.js 22 or newer. From `03-career-research`:

```powershell
npm.cmd install
```

Once a lockfile is committed, use `npm.cmd ci` on fresh checkouts to install its recorded versions.

Only on a fresh setup without an existing `.env`:

```powershell
Copy-Item .env.example .env
```

Configure `GEMINI_API_KEY`, `GEMINI_MODEL`, and `TAVILY_API_KEY`. The optional `PORT` defaults to `3003`. Do not overwrite an already configured `.env` with placeholders.

```powershell
npm.cmd start
```

For automatic restart on source changes:

```powershell
npm.cmd run dev
```

Use `npm` instead of `npm.cmd` on other platforms. This folder is independent of the previous assignments at runtime.

## Endpoint

`POST http://localhost:3003/career/analyze`

`Content-Type: application/json`

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": ["JavaScript", "Node.js", "Express", "MongoDB"],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

`targetRole`, `experienceLevel`, and `location` must be non-empty strings. `currentSkills` must be an array of non-empty strings; `[]` is valid and represents a beginner. Leading/trailing whitespace is removed. Extra fields are ignored. This implementation always uses four weeks; the optional `weeksAvailable` bonus is not implemented.

Successful responses return HTTP 200 with one non-empty `response` string. Its six section labels are:

```text
Market requirements:
Existing strengths:
Skill gaps and priorities:
Four-week roadmap:
Project recommendations:
Sources:
```

The roadmap explicitly includes Week 1 through Week 4. Source URLs appear in the final text. Raw tool messages, model metadata, and intermediate reasoning are not returned to clients.

Market requirements includes an `Evidence limits:` sentence. Numeric citations must map to numbered source entries containing retrieved URLs; unresolved internal reference IDs and duplicate source entries are rejected.

| Status | Meaning |
| --- | --- |
| 200 | Complete final analysis backed by an observed search and retrieved source URLs |
| 400 | Invalid fields, invalid JSON, or body larger than 32 KB; no model/search invocation |
| 502 | Model/search failure, timeout/limit reached, no usable evidence, empty/faulty final answer, or a URL not retrieved by search |

A 502 returns a generic `error` explaining that research could not be completed with verified evidence. It does not invent fallback market findings or expose provider errors.

## Research controls and limitations

- A reusable `ChatGoogle`, `TavilySearch`, and `createAgent()` are initialized once.
- Middleware requires a tool call before the first answer. The agent chooses the query and can refine searches.
- Search defaults to basic depth, general topic, and five results. The tool may accept agent-selected refinements such as advanced depth or time range.
- Each request is limited to three search calls, six model calls, and a 90-second abort signal. Model retries are disabled; runtime recursion is also bounded.
- Per-request callbacks record actual tool execution and collect returned evidence. Concurrent requests cannot reuse one another's sources.
- Empty or unusable search evidence and any recorded search error fail the request with 502.
- Final-message checks require an AI message with no pending tool calls, six non-empty sections, four explicit weeks, an evidence-limit disclosure, matching numbered citations, and source URLs found in this request's search results.
- URL matching checks provenance, not whether every claim is supported. Source recency, credibility, geographic relevance, and claim support still need review.
- Sparse, stale, or mismatched evidence must be disclosed in the answer. The prompt requires checking actual location and experience requirements, refining mismatched searches, and treating expired jobs and career guides appropriately. Search snippets cannot guarantee that a vacancy is still open or that the sample represents the whole market. The server checks for a disclosure but cannot prove its accuracy; manual review remains necessary.
- The profile and retrieved pages are treated as untrusted data. Prompt instructions reduce injection risk but do not guarantee resistance.

The timeout is an abort signal to the runtime, not a guarantee that every remote provider immediately cancels its work or usage charges.

## Files

```text
03-career-research/
  src/
    llm.js
    agent.js
    build-agent.js
    research.js
    evidence.js
    errors.js
    app.js
    server.js
  test/
    agent.test.js
    app.test.js
    evidence.test.js
    research.test.js
    live-checks.test.js
  fixtures/research.js
  scripts/
    verify-live.js
    live-checks.js
  docs/screenshots/
  .env.example
  .gitignore
  package.json
  README.md
```

`llm.js` loads credentials and creates Gemini; `agent.js` registers Tavily; `build-agent.js` supplies the research instructions and call limits. `research.js` invokes the agent and audits actual tools. `evidence.js` extracts final text and verifies sources/format. `app.js` validates requests and handles errors; `server.js` starts Express.

## Offline checks

```powershell
npm.cmd test
```

The tests cover profile validation, empty skills, final-message extraction, source provenance, search failures, malformed evidence, concurrency isolation, output sections, and bounded tool execution. Integration tests run a real LangChain agent loop with a scripted model and a replacement search tool; they do not make Gemini or Tavily calls. Fixtures are explicitly fictional and never used by the production server.

## Live checks and evidence

After configuring both keys:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The script runs ten HTTP scenarios. Five successful research cases use Gemini and Tavily; four validation cases use neither; the final failure case uses Gemini with a deliberately failing replacement search tool. This final case is labelled **simulated search outage** everywhere and does not claim Tavily actually suffered an outage. No failure switch is exposed by the production endpoint.

The script starts temporary servers on available local ports and closes them afterwards. It pauses 20 seconds after research attempts, including failures, to reduce quota bursts. It can take several minutes and consumes real API quota. All ten cases are attempted even when an earlier case fails. Each case records PASS or FAIL, and the command exits with a failure status if any check fails. An expected 400 or deliberately simulated 502 passes only when its checks pass.

The terminal and saved execution events include safe error categories and upstream HTTP statuses when available, including Gemini's `statusCode`. Raw provider messages, URLs, headers, and credentials are not logged. A 429 indicates an upstream rate or quota limit; it is not assumed for errors with an unknown status. The API response remains generic.

| Case | Expected behaviour |
| --- | --- |
| Frontend role with React | Frontend-specific plan and India-relevant research |
| Backend role with Node.js | Backend plan reflecting existing skills |
| AI beginner with no skills | Beginner-friendly plan; no invented strengths or job guarantee |
| Different target location | Germany-relevant research or explicit evidence limitations |
| Data analyst profile | Relevant SQL/Excel strengths, gaps, and projects |
| Missing target role | 400 before any upstream call |
| Invalid skills type | 400 before any upstream call |
| Non-string skill | 400 before any upstream call |
| Blank location | 400 before any upstream call |
| Simulated search outage | 502 with clear disclosure; no fabricated advice |

Generated evidence files:

- `docs/live-results.json`: actual requests, HTTP statuses, final responses, and tool-event summaries.
- `docs/search-evidence.json`: actual returned titles, URLs, and snippets for checking claim support.
- `docs/tool-executions.txt`: the same `[tool]` event summaries printed to the terminal, with request/run IDs, query, result counts, and URLs.
- `docs/test-results.html`: a readable report with PASS/FAIL counts, a case selector, failed-check details, and expandable execution evidence.

Re-running overwrites these files. Review all five research answers, open a sample of their cited URLs, and check that role/location claims are supported before taking final screenshots.

Capture response screenshots with the report's **Show case** dropdown. Include the request, status, full answer, and sources; use multiple images or browser full-page capture if a long answer does not fit. Save them in `docs/screenshots/`. At least five tested requests with screenshots are required; capturing all ten is preferable.

Also capture the terminal showing actual `[tool]` `tool_start` and `tool_end` events from a successful Tavily search. The saved text log preserves the complete trace, including the separately labelled failure test. No raw model reasoning is logged.

For manual testing, start the server and send the example JSON through Postman, or use a second terminal:

```powershell
$body = @{
    targetRole = "Backend Developer"
    currentSkills = @("JavaScript", "Node.js", "Express", "MongoDB")
    experienceLevel = "Fresher"
    location = "India"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3003/career/analyze" -Method Post -ContentType "application/json" -Body $body | ConvertTo-Json
```

## Verification status

Standalone dependencies and package-lock.json are present. All 22 offline test groups passed with this folder's installed dependencies. These include the real LangChain agent loop, tool audit callbacks, first-call search requirement, search limit, failure handling, safe provider diagnostics, citation mapping, evidence disclosures, and continuing the live verifier after failed cases.

The saved live run at `2026-12-14T21:13:43.413Z` passed all ten automated checks: five successful research cases, four invalid-input cases, and the simulated search outage. The terminal screenshot matches a successful recorded Tavily execution. Screenshots 6–10 correctly show validation and simulated-failure responses.

The updated prompt and citation checks improve source consistency, location relevance, and evidence-limit disclosures. Rerun `npm.cmd run test:live` to generate improved outputs with these updates, then review the results and refresh the research screenshots.

Sample source pages were opened during review. The [InsideEdge backend guide](https://insideedge.club/roadmaps/backend-developer) covers the cited technical topics but is a learning guide. The [Hexer Hire analyst guide](https://hexerhire.in/blog/data-analyst-fresher-jobs-2026) supports the SQL, Excel, BI, and Python observations while warning that search results can contain experienced roles. The Munich recruitment page was inaccessible to the review browser, so its full contents could not be independently verified. Stored snippets remain available for comparison in `docs/search-evidence.json`.

## Submission checklist

- [x] Separate assignment folder, source, package.json, .gitignore, and .env.example
- [x] Setup, run commands, endpoint documentation, and test scenarios
- [x] LangChain createAgent() with Tavily Search
- [x] Required profile validation; empty currentSkills array allowed
- [x] Actual search required before successful market analysis
- [x] Skill comparison, four-week roadmap, projects, and source URLs
- [x] Search failure/no-evidence handling and final AI text extraction
- [x] Offline evidence, agent, HTTP, and verifier checks passed
- [x] Standalone dependencies installed and package-lock.json generated
- [x] Standalone npm test passed
- [x] At least five live requests tested with response screenshots
- [x] Sample source links and claim support reviewed
- [x] Tool-execution logs and terminal screenshot captured
- [x] Files checked for credentials and personal data before commit

## Sources

- [Assignment brief](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/assignments/week-1/03-career-research.md)
- [Shared submission requirements](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/assignments/week-1/README.md)
- [LangChain Tavily integration](https://docs.langchain.com/oss/javascript/integrations/tools/tavily_search)
- [LangChain middleware](https://docs.langchain.com/oss/javascript/langchain/middleware/built-in)
