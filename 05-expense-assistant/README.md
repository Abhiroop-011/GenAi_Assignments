# Assignment 05 — AI Smart Expense Assistant

An Express API that answers spending questions and suggests ways to reduce expenses using a LangChain agent and calculation tools.

## Setup

Requires Node.js 22 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

From `05-expense-assistant`:

```powershell
npm.cmd ci
```

On first setup, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. The default port is `3005`.

```powershell
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts. On macOS or Linux, use `npm` instead of `npm.cmd`.

## API

`POST http://localhost:3005/expenses/chat`

Content type: `application/json`

```json
{
  "prompt": "Where am I spending the most, and how much budget is left?"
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
| `get_total_expenses` | Total monthly spending |
| `get_category_expenses` | Spending in one category |
| `get_expense_breakdown` | Category totals and highest spending category |
| `get_budget_status` | Budget, remaining balance, and an optional proposed purchase |

All amounts are calculated in JavaScript and returned in INR. The model explains the results and suggests changes based on the category breakdown. The data represents one simulated month and is read-only.

The sample expenses total INR 13,500 against a budget of INR 20,000, leaving INR 6,500. Shopping is the highest category at INR 5,500. A proposed purchase of INR 8,000 exceeds the remaining budget by INR 1,500.

`src/tools.js` contains the custom tools, `src/prompt.js` contains the agent instructions, and `src/runtime.js` handles agent invocation and tool logs. `src/app.js` validates requests and `src/server.js` starts Express.

## Testing

Run the local tests:

```powershell
npm.cmd test
```

The local tests cover totals, category breakdowns, budget boundaries, decimal amounts, empty data, unknown categories, tool schemas, agent execution, and HTTP errors. Live cases include individual and combined spending questions, purchase affordability, savings suggestions, and invalid input.

Run the live scenarios and open the report:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The script attempts every case and records PASS or FAIL. Live tests use API quota and pause between requests.

Results are saved in [live-results.json](docs/live-results.json) and [test-results.html](docs/test-results.html). Tool execution logs are in [tool-executions.txt](docs/tool-executions.txt). Screenshots are in [docs/screenshots](docs/screenshots/).
