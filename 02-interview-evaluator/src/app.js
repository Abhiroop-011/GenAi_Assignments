import express from "express";

export function createApp(evaluateAnswer) {
  const app = express();
  app.use(express.json({ limit: "32kb" }));

  app.post("/interview/evaluate", async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }

    const input = {};
    for (const field of ["topic", "difficulty", "question", "candidateAnswer"]) {
      if (typeof body[field] !== "string" || !body[field].trim()) {
        return res.status(400).json({ error: `${field} must be a non-empty string` });
      }
      input[field] = body[field].trim();
    }

    try {
      const answer = await evaluateAnswer(input);
      const response = typeof answer === "string" ? answer.trim() : "";
      if (!response) {
        throw new Error("The AI service returned an empty answer");
      }
      return res.status(200).json({ response });
    } catch (error) {
      console.error("Interview evaluation failed", {
        status: typeof error?.status === "number" ? error.status : "unknown",
      });
      return res.status(502).json({
        error: "The AI service could not evaluate the answer. Please try again.",
      });
    }
  });

  app.use((error, req, res, next) => {
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must contain valid JSON" });
    }
    if (error.type === "entity.too.large") {
      return res.status(400).json({ error: "Request body is too large" });
    }
    console.error("Request processing failed");
    return res.status(500).json({ error: "An unexpected server error occurred" });
  });

  return app;
}
