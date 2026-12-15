# Assignment 06 — AI Shopping Advisor

An Express API that helps shoppers find products within a budget, check stock, and compare store products with external search results.

## Setup

Requires Node.js 22 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). A Tavily key from the [Tavily dashboard](https://app.tavily.com) is also needed.

From `06-shopping-advisor`:

```powershell
npm.cmd ci
```

On first setup, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` and `TAVILY_API_KEY` in `.env`. The default port is `3006`.

```powershell
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts. On macOS or Linux, use `npm` instead of `npm.cmd`.

## API

`POST http://localhost:3006/shopping/chat`

Content type: `application/json`

```json
{
  "prompt": "Recommend an available laptop with at least 16GB RAM within INR 60000 from your store."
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
| `search_product` | Product details from the store catalogue |
| `filter_products` | Category, inclusive price, and minimum RAM filters |
| `check_stock` | Product availability |
| `calculate_bundle` | Combined price, stock, and budget check |
| `tavily_search` | External product and price research |

Store prices and stock are fictional and come from `src/data.js`. Filtering and bundle calculations run in JavaScript. Out-of-stock products can appear in search results but are not recommended as available purchases.

Routine store questions use internal tools. Explicit online comparisons use Tavily as well. General questions, such as what an operating system is, can be answered directly.

External findings are kept separate from store prices and include retrieved source links. Broad names such as ASUS Vivobook do not identify an exact model or configuration, so comparisons explain those limits.

`src/tools.js` contains the custom tools, `src/prompt.js` contains the agent instructions, and `src/runtime.js` handles agent invocation and tool logs. `src/app.js` validates requests and `src/server.js` starts Express.

## Testing

Run the local tests:

```powershell
npm.cmd test
```

The local tests cover product lookup, inclusive filters, RAM, stock, bundle calculations, invalid tool arguments, agent execution, and HTTP errors. Live cases cover prices, availability, recommendations, an external comparison, a bundle, a general question, an unknown product, and invalid input.

Run the live scenarios and open the report:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The script attempts every case and records PASS or FAIL. Live tests use API quota and pause between requests.

Results are saved in [live-results.json](docs/live-results.json) and [test-results.html](docs/test-results.html). Tool execution logs are in [tool-executions.txt](docs/tool-executions.txt). Search results are saved in [search-evidence.json](docs/search-evidence.json). Screenshots are in [docs/screenshots](docs/screenshots/).
