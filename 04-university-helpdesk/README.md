# Assignment 04 — AI University Helpdesk

An Express API that answers university questions using a LangChain agent and an internal policy lookup tool.

## Setup

Requires Node.js 22 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

From `04-university-helpdesk`:

```powershell
npm.cmd ci
```

On first setup, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. The default port is `3004`.

```powershell
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts. On macOS or Linux, use `npm` instead of `npm.cmd`.

## API

`POST http://localhost:3004/helpdesk/chat`

Content type: `application/json`

```json
{
  "prompt": "When are my exams and when are fees due?"
}
```

The prompt must be a non-empty string. Successful requests return a single `response` string containing the final answer.

| Status | Meaning |
| --- | --- |
| 200 | Answer generated |
| 400 | Invalid prompt, malformed JSON, or request larger than 16 KB |
| 502 | Model/tool failure or an empty answer |

## How it works

| Tool | Purpose |
| --- | --- |
| `get_university_information` | Looks up attendance, exams, fees, library hours, assignments, or scholarships |

The agent chooses the relevant topic and calls the lookup tool. Questions about multiple topics trigger multiple lookups. Unknown topics return a not-found result, so the assistant can explain that the information is unavailable.

The university policies are fictional assignment data stored in `src/data.js`.

`src/tools.js` contains the custom tools, `src/prompt.js` contains the agent instructions, and `src/runtime.js` handles agent invocation and tool logs. `src/app.js` validates requests and `src/server.js` starts Express.

## Testing

Run the local tests:

```powershell
npm.cmd test
```

The local tests cover policy lookups, paraphrase aliases, unknown topics, tool schemas, agent execution, HTTP validation, and upstream failures. Live cases cover library hours, fee and exam deadlines, attendance, missing information, scholarship eligibility, and invalid prompts.

Run the live scenarios and open the report:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The script attempts every case and records PASS or FAIL. Live tests use API quota and pause between requests.

Results are saved in [live-results.json](docs/live-results.json) and [test-results.html](docs/test-results.html). Tool execution logs are in [tool-executions.txt](docs/tool-executions.txt). Screenshots are in [docs/screenshots](docs/screenshots/).
