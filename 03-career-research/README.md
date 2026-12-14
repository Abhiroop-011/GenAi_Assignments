# Assignment 03 — AI Career Research Assistant

An Express API that researches job requirements using Gemini, LangChain, and Tavily. It compares the results with a student's skills and location, then suggests a four-week learning plan and projects.

## Setup

Requires Node.js 22 or newer, a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey), and a Tavily API key from the [Tavily dashboard](https://app.tavily.com).

From `03-career-research`:

```powershell
npm.cmd ci
```

On first setup, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY`, `GEMINI_MODEL`, and `TAVILY_API_KEY` in `.env`. The default port is `3003`.

```powershell
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts. On macOS or Linux, use `npm` instead of `npm.cmd`.

## API

`POST http://localhost:3003/career/analyze`

Content type: `application/json`

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": ["JavaScript", "Node.js", "Express", "MongoDB"],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

`targetRole`, `experienceLevel`, and `location` must be non-empty strings. `currentSkills` must be an array of non-empty strings; an empty array is allowed.

A successful response contains a single `response` string with these sections:

```text
Market requirements:
Existing strengths:
Skill gaps and priorities:
Four-week roadmap:
Project recommendations:
Sources:
```

The roadmap includes Week 1 through Week 4. Sources must use URLs returned by the search tool, and inline citations must match the source list.

| Status | Meaning |
| --- | --- |
| 200 | Research and learning plan returned |
| 400 | Invalid fields, malformed JSON, or request larger than 32 KB |
| 502 | Model/search failure, timeout, missing evidence, or invalid answer format |

## How it works

Express validates the profile and sends it to a LangChain `createAgent()` instance. The agent chooses a Tavily search query, reads the results, and writes the final advice. The server checks that a search ran and validates the response before returning it.

| File | Purpose |
| --- | --- |
| `src/llm.js` | Gemini model and environment configuration |
| `src/agent.js` | Tavily tool and agent initialization |
| `src/build-agent.js` | Research prompt and call limits |
| `src/research.js` | Agent invocation and tool execution logs |
| `src/evidence.js` | Text extraction, citation, and response checks |
| `src/errors.js` | Error summaries |
| `src/app.js` | Endpoint, input validation, and error handling |
| `src/server.js` | Server startup |

Each request allows up to three search calls and six model calls, with a 90-second timeout. Search uses basic depth and returns up to five results per call.

The answer includes an evidence-limit disclosure for incomplete or mismatched results. Retrieved URLs and valid citations help trace the advice, but source relevance and factual accuracy still need review.

## Testing

Run the local tests:

```powershell
npm.cmd test
```

These cover profile validation, empty skills, agent and tool execution, search failures, response format, citation matching, and request isolation. They use a scripted model and replacement search tool.

Run the ten live scenarios and open the report:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The scenarios cover frontend, backend, AI beginner, Germany-based backend, and data analyst profiles; four invalid-input cases; and a simulated search outage. The outage test deliberately replaces the search tool with one that throws an error.

The script attempts every case, records PASS or FAIL, and pauses 20 seconds between research attempts. Live research uses Gemini and Tavily quota.

| File | Contents |
| --- | --- |
| [live-results.json](docs/live-results.json) | Requests, responses, statuses, and test results |
| [search-evidence.json](docs/search-evidence.json) | Retrieved titles, URLs, and snippets |
| [tool-executions.txt](docs/tool-executions.txt) | Tool execution logs |
| [test-results.html](docs/test-results.html) | Browser report |
| [screenshots](docs/screenshots/) | Response and terminal screenshots |

Rerun `npm.cmd run test:live` for improved outputs from the updated prompt, then refresh the research screenshots.
