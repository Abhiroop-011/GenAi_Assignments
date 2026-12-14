# Assignment 01 — AI Customer Support Assistant

An Express API that uses Gemini to draft customer support replies based on company policies. The customer can choose a professional, friendly, or apologetic tone.

## Setup

Requires Node.js 22 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

From `01-customer-support`:

```powershell
npm.cmd ci
```

On first setup, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. The default port is `3001`.

```powershell
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts. On macOS or Linux, use `npm` instead of `npm.cmd`.

## API

`POST http://localhost:3001/support/reply`

Content type: `application/json`

```json
{
  "customerName": "Rahul",
  "complaint": "I received a damaged product yesterday.",
  "tone": "professional"
}
```

All fields must be non-empty strings. Supported tones are `professional`, `friendly`, and `apologetic`.

Response format:

```json
{
  "response": "A generated customer support reply."
}
```

| Status | Meaning |
| --- | --- |
| 200 | Reply generated |
| 400 | Invalid fields, malformed JSON, or request larger than 16 KB |
| 502 | Gemini request failed or returned an empty answer |

## Company policies

- Returns are accepted within seven days of delivery.
- Refunds take five to seven business days after approval.
- Damaged products can be replaced after verification.
- Orders can be cancelled only before shipment.

## How it works

Express validates the request before calling Gemini. The model receives the company policies, customer complaint, and selected tone. The API extracts the final reply and returns it as JSON.

| File | Purpose |
| --- | --- |
| `src/gemini.js` | Gemini client and environment configuration |
| `src/support.js` | Company policies, prompt, and generated reply |
| `src/app.js` | Endpoint, validation, and error handling |
| `src/server.js` | Server startup |

The API drafts replies; refunds, replacements, and order changes still need to be handled by customer support.

## Testing

Run the local tests:

```powershell
npm.cmd test
```

These cover input validation, tone selection, error handling, and empty model responses without calling Gemini.

Run the ten live scenarios and open the report:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The scenarios cover damaged products, late returns, refunds, compensation requests, shipped orders, different tones, invalid input, and attempts to override the company policy. Live tests use the configured Gemini API quota.

Results are saved in [live-results.json](docs/live-results.json) and [test-results.html](docs/test-results.html). Screenshots are in [docs/screenshots](docs/screenshots/).
