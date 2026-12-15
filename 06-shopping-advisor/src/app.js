import express from "express";

export function createApp(answer, endpoint) {
  const app = express();
  app.use(express.json({ limit: "16kb" }));
  app.post(endpoint, async (req, res) => {
    if (!req.body || Array.isArray(req.body) || typeof req.body.prompt !== "string" || !req.body.prompt.trim()) {
      return res.status(400).json({ error: "prompt must be a non-empty string" });
    }
    try {
      const response = await answer(req.body.prompt.trim());
      if (typeof response !== "string" || !response.trim()) throw new Error("Empty answer");
      return res.json({ response: response.trim() });
    } catch {
      return res.status(502).json({ error: "The assistant could not complete this request. Please try again." });
    }
  });
  app.use((error, req, res, next) => {
    if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must contain valid JSON" });
    if (error.type === "entity.too.large") return res.status(400).json({ error: "Request body is too large" });
    return res.status(500).json({ error: "An unexpected server error occurred" });
  });
  return app;
}
