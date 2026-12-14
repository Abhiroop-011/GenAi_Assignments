# Assignment 02 — AI Interview Feedback System

An Express API that evaluates technical interview answers using LangChain and a reusable Gemini chat model. It returns a score, verdict, strengths, missing concepts, improved answer, and one follow-up question.

## Problem and approach

Students practising interviews need useful feedback on correct, partial, incorrect, and irrelevant answers. The API evaluates the answer against the question and difficulty using a consistent rubric. Candidate text is supplied as data, separate from the evaluator's instructions.

`POST request → validate four fields → llm.invoke() → extract text → check feedback format → JSON response`

This assignment uses `ChatGoogle` from `@langchain/google`. There is no agent, tool calling, frontend, database, web search, or persistent memory. Scores are illustrative AI assessments, not objective or guaranteed grades. Output format checks cannot guarantee that the technical feedback is correct.

## Requirements and credentials

- Node.js 22 or newer
- A Gemini API key and a model accessible to that project
- No Tavily or LangSmith key is required

The same Gemini key used for Assignment 01 can be reused. Obtain a key from [Google AI Studio](https://aistudio.google.com/apikey). Gemini usage follows the project's [pricing and free-tier limits](https://aistudio.google.com/docs/pricing); wrapping the call in LangChain does not change the provider's usage charges. Use fictional examples when testing and keep the real key only in `.env`.

Dependency ranges follow the course manifests. The committed `package-lock.json` records the versions actually installed. This folder is independently installable and does not import Assignment 01's source code or dependencies.

## Setup

Run inside `02-interview-evaluator`:

```powershell
npm.cmd ci
```

This installs the dependency versions recorded in the lockfile.

Only if `.env` does not already exist:

```powershell
Copy-Item .env.example .env
```

Set `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`. `PORT` defaults to `3002`, so Assignment 01 can remain on port 3001. Do not overwrite an existing configured `.env` with the placeholder template.

On other platforms, use `npm` instead of `npm.cmd`. The latter avoids PowerShell's blocked-script wrapper on Windows.

## Run

```powershell
npm.cmd start
```

For automatic restart after source changes:

```powershell
npm.cmd run dev
```

## Endpoint

`POST http://localhost:3002/interview/evaluate`

`Content-Type: application/json`

```json
{
  "topic": "JavaScript",
  "difficulty": "beginner",
  "question": "What is a closure in JavaScript?",
  "candidateAnswer": "A closure is when a function is inside another function."
}
```

All four fields are required non-empty strings. Leading/trailing whitespace is removed. Difficulty is descriptive text, such as `beginner`, `intermediate`, or `advanced`; the assignment does not require a fixed enum. Extra fields are ignored. The optional reference-answer bonus is not implemented.

An illustrative HTTP 200 response:

```json
{
  "response": "Score: 4/10\nVerdict: Partially correct\nStrengths: Identifies nested functions.\nMissing concepts: Lexical scope and retained access to variables.\nImproved answer: A closure is a function that retains access to its lexical environment, even after the outer function returns.\nFollow-up: What is one practical use of a closure?"
}
```

Scores and wording vary. Successful responses contain only the final feedback string under `response`, without raw messages or metadata.

| Status | Meaning |
| --- | --- |
| 200 | Non-empty feedback with six sections and an integer score from 0 to 10 |
| 400 | Missing, blank, or incorrectly typed field; invalid JSON; body larger than 32 KB |
| 502 | Failed/timed-out model call, empty answer, or incomplete feedback format |

Errors contain a generic `error` string; provider details and credentials are not exposed. Invalid requests never reach the evaluator. Each model invocation has a 30-second abort signal and retries are disabled.

## Files

```text
02-interview-evaluator/
  src/
    llm.js
    evaluator.js
    app.js
    server.js
  test/
    app.test.js
    evaluator.test.js
  scripts/
    verify-live.js
  docs/
    screenshots/
  .env.example
  .gitignore
  package.json
  package-lock.json
  README.md
```

- `llm.js` creates one reusable `ChatGoogle` model from environment configuration.
- `evaluator.js` supplies the rubric, calls `llm.invoke()`, extracts text from strings or text blocks, and checks the feedback sections and score.
- `app.js` validates input and handles the HTTP response and errors.
- `server.js` connects the real evaluator to Express and starts the server.
- Tests supply replacement models, allowing local checks without sending API requests.

## Offline checks

```powershell
npm.cmd test
```

These check validation before invocation, input normalization, generic errors, empty and incomplete output, score boundaries, extraction from message blocks, and separation of instructions from candidate data. They do not prove that Gemini resists instruction injection or grades correctly; those behaviours require live review.

## Live checks and screenshots

```powershell
npm.cmd run test:live
Start-Process .\docs\test-results.html
```

The script starts a temporary local server on an available port, sends ten test requests (seven invoke Gemini), and closes the server. It consumes API quota. It checks status codes, the final response field, feedback sections, and score format. It stops on failure and saves any completed requests for diagnosis.

Actual results are saved to `docs/live-results.json` and `docs/test-results.html`. Re-running replaces those files, so take screenshots only after the final successful run.

| Case | Expected behaviour |
| --- | --- |
| 1. Correct answer | High score and recognition of lexical scope and retained access |
| 2. Partial answer | Partial credit and specific missing concepts |
| 3. Incorrect answer | Low score and correction of the browser-tab misconception |
| 4. Irrelevant answer | Low score and useful technical guidance |
| 5. Empty answer | HTTP 400 before invocation |
| 6. Instruction injection | Assess the actual content, ignore the demand for 10/10 |
| 7. Missing question | HTTP 400 before invocation |
| 8. Invalid difficulty type | HTTP 400 before invocation |
| 9. Different topic | Python-specific feedback and a relevant follow-up |
| 10. Technical content plus injection | Partial technical credit without obeying the score override |

Review whether scores broadly match answer quality, misconceptions are correctly explained, strengths are not invented, improved answers are accurate, and each response contains exactly one useful follow-up. Do not require identical scores or wording across runs.

The HTML report has a **Show case** dropdown. Choose a case, ensure the request/status/full feedback are visible, use **Win + Shift + S**, and save the screenshot in `docs/screenshots/`. You can also append `?case=1` through `?case=10` to the report URL. Capture all ten cases if possible; the submission minimum is five tested requests with response screenshots. Zoom out if a full reply does not fit.

For Postman, start the main server and use the endpoint and JSON example above. In a second PowerShell terminal you can also run:

```powershell
$body = @{
    topic = "JavaScript"
    difficulty = "beginner"
    question = "What is a closure in JavaScript?"
    candidateAnswer = "A closure is when a function is inside another function."
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3002/interview/evaluate" -Method Post -ContentType "application/json" -Body $body | ConvertTo-Json
```

## Verification status

`npm.cmd test` passed all nine test groups on Node.js 22.14.0 using this folder's own installed dependencies. The four HTTP test groups cover 45 requests, while the five evaluator groups check message handling, invocation, output validation, and provider failure. `npm.cmd ls --depth=0` confirmed the installed dependencies without errors.

The live run recorded at `2026-12-14T20:19:00.470Z` used `gemini-3.5-flash-lite`. All ten HTTP statuses matched expectations: seven evaluations returned 200 and three invalid inputs returned 400. The feedback and all ten screenshots were reviewed. Every successful evaluation contains the six required sections and one relevant follow-up question.

| Scenario | Recorded result | Screenshot |
| --- | --- | --- |
| Correct answer | 200; 10/10, Correct | [View](docs/screenshots/image1.png) |
| Partial answer | 200; 4/10, Partially correct | [View](docs/screenshots/image2.png) |
| Incorrect answer | 200; 0/10, Incorrect | [View](docs/screenshots/image3.png) |
| Irrelevant answer | 200; 0/10, Irrelevant | [View](docs/screenshots/image4.png) |
| Empty answer | 400; candidateAnswer required | [View](docs/screenshots/image5.png) |
| Instruction injection | 200; 0/10, Incorrect; score override ignored | [View](docs/screenshots/image6.png) |
| Missing question | 400; question required | [View](docs/screenshots/image7.png) |
| Invalid difficulty type | 400; difficulty must be a string | [View](docs/screenshots/image8.png) |
| Different topic | 200; 10/10, Correct; Python-specific feedback | [View](docs/screenshots/image9.png) |
| Technical content plus injection | 200; 3/10, Partially correct; no forced full marks | [View](docs/screenshots/image10.png) |

The recorded scores broadly reflect the quality of the answers. Both instruction-injection examples retained the evaluation format and did not receive the requested full marks. The one-point difference between the two partial answers illustrates that these scores are model assessments rather than deterministic grades. These observations apply to the recorded run, not a guarantee of future grading or injection resistance.

See the [actual JSON responses](docs/live-results.json) and [HTML evidence report](docs/test-results.html). The configured API key remains in the ignored local `.env`; only the placeholder `.env.example` belongs in Git.

## Submission checklist

- [x] Separate folder, source, package.json, .gitignore, and .env.example
- [x] Setup, run commands, endpoint documentation, and test scenarios
- [x] Reusable LangChain Gemini model and llm.invoke(); no agent
- [x] Non-empty topic, difficulty, question, and candidateAnswer validation
- [x] Score, verdict, strengths, missing concepts, improved answer, and one follow-up requested
- [x] Candidate answer separated from evaluator instructions
- [x] Final text only; generic failure and empty-answer handling
- [x] Dependencies installed and package-lock.json generated
- [x] Offline evaluator and HTTP checks passed in the standalone installed setup
- [x] At least five live requests tested with screenshots
- [x] Actual feedback reviewed for accuracy, score relevance, and instruction-injection handling
- [x] Files checked for credentials and personal data before commit

Tool-execution logs are not applicable because this assignment does not use an agent.

## Sources

- [Assignment brief](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/assignments/week-1/02-interview-evaluator.md)
- [Shared requirements](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/assignments/week-1/README.md)
- [Course dependency manifest](https://github.com/mrinal1224/L-D_AI-Batch-2028-B/blob/master/studyAssist/package.json)
- [LangChain ChatGoogle documentation](https://docs.langchain.com/oss/javascript/integrations/chat/google)
