import express from "express";
import { describeError } from "./errors.js";

export function createApp(analyzeCareer) {
  const app = express();
  app.use(express.json({ limit: "32kb" }));

  app.post("/career/analyze", async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Request body must be a JSON object" });
    }
    const profile = {};
    for (const field of ["targetRole", "experienceLevel", "location"]) {
      if (typeof body[field] !== "string" || !body[field].trim()) {
        return res.status(400).json({ error: `${field} must be a non-empty string` });
      }
      profile[field] = body[field].trim();
    }
    if (!Array.isArray(body.currentSkills) || body.currentSkills.some((skill) => typeof skill !== "string" || !skill.trim())) {
      return res.status(400).json({ error: "currentSkills must be an array of non-empty strings; an empty array is allowed" });
    }
    profile.currentSkills = body.currentSkills.map((skill) => skill.trim());

    try {
      const answer = await analyzeCareer(profile);
      const response = typeof answer === "string" ? answer.trim() : "";
      if (!response) throw new Error("Empty career analysis");
      return res.status(200).json({ response });
    } catch (error) {
      console.error("Career research failed", describeError(error));
      return res.status(502).json({
        error: "Career research could not be completed with verified search evidence. The AI or search service may be unavailable or returned insufficient evidence. Please try again.",
      });
    }
  });

  app.use((error, req, res, next) => {
    if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must contain valid JSON" });
    if (error.type === "entity.too.large") return res.status(400).json({ error: "Request body is too large" });
    console.error("Request processing failed");
    return res.status(500).json({ error: "An unexpected server error occurred" });
  });
  return app;
}
