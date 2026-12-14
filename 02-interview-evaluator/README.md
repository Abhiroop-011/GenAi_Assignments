# Assignment 02 — AI Interview Feedback System

An Express API that evaluates technical interview answers using LangChain and Gemini. It returns a score, verdict, strengths, missing concepts, an improved answer, and a follow-up question.

## Setup

Requires Node.js 22 or newer and a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey). The same key used for Assignment 01 can be reused.

From `02-interview-evaluator`:

```powershell
npm.cmd ci
```

On first setup, create the environment file:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. The default port is `3002`.

```powershell
npm.cmd start
```

Use `npm.cmd run dev` for automatic restarts. On macOS or Linux, use `npm` instead of `npm.cmd`.

## API

`POST http://localhost:3002/interview/evaluate`

Content type: `application/json`

```json
{
  "topic": "JavaScript",
  "difficulty": "beginner",
  "question": "What is a closure in JavaScript?",
  "candidateAnswer": "A closure is when a function is inside another function."
}
```

All four fields must be non-empty strings. Difficulty can be descriptive text such as `beginner`, `intermediate`, or `advanced`.

Example response:

```json
{
  "response": "Score: 4/10\nVerdict: Partially correct\nStrengths: Identifies nested functions.\nMissing concepts: Lexical scope and retained access to variables.\nImproved answer: A closure is a function that retains access to its lexical environment, even after the outer function returns.\nFollow-up: What is one practical use of a closure?"
}
```

The score is an integer from 0 to 10. Scores and wording can vary between requests.

| Status | Meaning |
| --- | --- |
| 200 | Feedback returned with all six sections |
| 400 | Invalid fields, malformed JSON, or request larger than 32 KB |
| 502 | Model request failed, timed out, or returned incomplete feedback |

## How it works

Express validates the input and passes it to a reusable `ChatGoogle` model through `llm.invoke()`. The question and candidate answer are kept separate from the evaluation instructions. The response is checked for the required sections and score before being returned.

| File | Purpose |
| --- | --- |
| `src/llm.js` | Gemini model and environment configuration |
| `src/evaluator.js` | Evaluation prompt, model call, and feedback validation |
| `src/app.js` | Endpoint, input validation, and error handling |
| `src/server.js` | Server startup |

Each model call has a 30-second timeout and retries are disabled.

## Testing

Run the local tests:

```powershell
npm.cmd test
```

These cover validation, score boundaries, feedback format, message extraction, and model failures using replacement models.

Run the ten live scenarios and open the report:

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The scenarios cover correct, partial, incorrect, irrelevant, and empty answers, different topics, invalid fields, and attempts to force a higher score. Live tests use the configured Gemini API quota.

Results are saved in [live-results.json](docs/live-results.json) and [test-results.html](docs/test-results.html). Screenshots are in [docs/screenshots](docs/screenshots/).
