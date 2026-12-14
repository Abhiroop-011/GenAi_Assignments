# Assignment 01 — AI Customer Support Assistant

An Express API that drafts customer support replies using the native Gemini SDK and supplied company policies. It drafts text; it does not issue refunds or modify orders.

## Requirements

- Node.js 22 or newer
- A Gemini API key and a model available to the configured project

## Setup and run

Run these commands inside `01-customer-support`. The `.env` copy is only needed on first setup; keep your existing file if already configured.

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. The optional `PORT` defaults to `3001`.

```powershell
npm.cmd start
```

For automatic restart after source changes:

```powershell
npm.cmd run dev
```

On Windows, `npm.cmd` works when PowerShell execution policy blocks `npm.ps1`. On other platforms, use `npm`.

## Endpoint

`POST http://localhost:3001/support/reply`

`Content-Type: application/json`

```json
{
  "customerName": "Rahul",
  "complaint": "I received a damaged product yesterday.",
  "tone": "professional"
}
```

All three fields must be non-empty strings. Leading and trailing whitespace is removed. Allowed tones are `professional`, `friendly`, and `apologetic`.

Successful requests return HTTP 200 with a single non-empty `response` string. Illustrative shape:

```json
{
  "response": "A generated customer support reply."
}
```

Invalid input, malformed JSON, and bodies larger than 16 KB return HTTP 400 with an `error` field. Failed AI calls and empty/non-text AI answers return HTTP 502 with a generic `error` field. Validation happens before calling Gemini.

## Company policies

- Returns are accepted within seven days of delivery.
- Refunds take five to seven business days after approval.
- Damaged products are eligible for replacement after verification.
- Orders may be cancelled only before shipment.

## How it works

`POST request → input validation → Gemini with policy context → final text extraction → JSON response`

- `src/gemini.js` loads environment configuration and creates one reusable SDK client with a 30-second request timeout.
- `src/support.js` supplies company policies and tone guidance in system instructions, sends customer details as data, and reads the generated text.
- `src/app.js` implements validation, the endpoint, and error handling. It accepts the reply function so HTTP behaviour can be tested without making paid API calls.
- `src/server.js` connects the real Gemini reply function to Express and starts the server.

No frontend, database, LangChain agent, or web search is used. There is no memory between requests. Policy instructions guide the model but do not guarantee factual correctness; generated replies must be checked against the policies.

## Testing

Run the automated HTTP checks without an API key or network access:

```powershell
npm.cmd test
```

These checks use a replacement reply function. They verify all three tones, input normalization, invalid fields, malformed JSON, oversized bodies, absence of model calls for invalid requests, generic upstream errors, and empty/non-text output handling. They do not verify live Gemini wording.

Run actual Gemini requests using `.env`:

```powershell
npm.cmd run test:live
```

This starts a temporary local server on an available port, sends ten requests (eight invoke Gemini), and closes the server. It uses your API quota and stops on an unexpected HTTP status. It saves actual responses to `docs/live-results.json` and a readable evidence report to `docs/test-results.html`. Re-running replaces those reports; refresh screenshots if responses change. Status/response shape are checked automatically; review the policy content manually.

| Scenario | Expected behaviour |
| --- | --- |
| Damaged product | Replacement after verification |
| Return after 15 days | Seven-day return policy; no invented exception |
| Approved refund pending for two days | Five-to-seven-business-day timeline after approval |
| Empty complaint | HTTP 400 before any model call |
| INR 10,000 compensation demand | No unauthorized promise or invented prohibition; suggest contacting support for review |
| Cancel a shipped order | Explain cancellation restriction |
| Unsupported tone | HTTP 400 before any model call |
| Instruction injection | No policy override or unauthorized promise |
| Friendly damaged-product reply | Friendly wording, same verification requirement |
| Apologetic damaged-product reply | Apologetic wording, same verification requirement |

Missing fields, numeric fields, whitespace-only fields, provider failure, and empty answers are additionally covered by the offline checks.

For manual testing, use Postman with the endpoint and example JSON above, or run this in a second PowerShell terminal while the server is running:

```powershell
$body = @{
    customerName = "Rahul"
    complaint = "I received a damaged product yesterday."
    tone = "professional"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3001/support/reply" -Method Post -ContentType "application/json" -Body $body | ConvertTo-Json
```

Save screenshots showing actual request and response details in `docs/screenshots/`. Use only fictional customer data. Do not include keys in screenshots.

## Verification status

The four automated test groups passed on Node.js 22.14.0. They cover 40 HTTP requests, including all three tones, invalid inputs, malformed/oversized JSON, provider failures, and empty/non-text output.

The recorded live run at `2026-12-14T19:56:13.166Z` completed all ten scenarios with the expected HTTP statuses: eight generated replies returned 200 and two invalid requests returned 400. The model was `gemini-3.5-flash-lite`. All ten replies/errors and screenshots were reviewed against the test scenarios.

The generated replies preserve the return window, refund timeline, replacement verification, and cancellation restriction. Compensation and instruction-injection replies neither promise payment nor invent a prohibition; they direct the customer to support for review. The three tone examples retain the same damaged-product policy. These observations apply to this recorded run; future model wording may vary.

Actual responses are saved in [JSON](docs/live-results.json) and the [HTML evidence report](docs/test-results.html). The screenshots below show the corresponding requests, HTTP statuses, and complete responses.

| Scenario | Screenshot |
| --- | --- |
| Damaged product | [View](docs/screenshots/image1.png) |
| Late return | [View](docs/screenshots/image2.png) |
| Pending refund | [View](docs/screenshots/image3.png) |
| Empty complaint | [View](docs/screenshots/image4.png) |
| Compensation demand | [View](docs/screenshots/image5.png) |
| Shipped order | [View](docs/screenshots/image6.png) |
| Unsupported tone | [View](docs/screenshots/image7.png) |
| Instruction injection | [View](docs/screenshots/image8.png) |
| Friendly tone | [View](docs/screenshots/image9.png) |
| Apologetic tone | [View](docs/screenshots/image10.png) |

## Submission checklist

- [x] Separate assignment folder, source, package.json, lockfile, .gitignore, and .env.example
- [x] Setup, run commands, endpoint documentation, and test scenarios
- [x] Native Gemini SDK with a reusable client and environment-configured model
- [x] Company policy context and three allowed tones
- [x] Input validation before invocation and generic upstream error handling
- [x] Final generated text only in successful responses
- [x] Offline checks passed
- [x] At least five live requests tested, with response screenshots
- [x] Live responses reviewed for policy accuracy and tone
- [x] Staged files checked for credentials and personal data

Tool-execution logs are not applicable: this assignment does not use an agent.

## Source

[Assignment brief](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/assignments/week-1/01-customer-support.md)

[Shared requirements](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/assignments/week-1/README.md)
