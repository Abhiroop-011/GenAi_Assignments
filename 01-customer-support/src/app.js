import express from "express";

const allowedTones = ["professional", "friendly", "apologetic"];

export function createApp(generateReply) {
  const app = express();

  app.use(express.json({ limit: "16kb" }));

  app.post("/support/reply", async (req, res) => {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({
        error: "Request body must be a JSON object",
      });
    }

    for (const field of ["customerName", "complaint", "tone"]) {
      if (typeof body[field] !== "string" || !body[field].trim()) {
        return res.status(400).json({
          error: `${field} must be a non-empty string`,
        });
      }
    }

    const customerName = body.customerName.trim();
    const complaint = body.complaint.trim();
    const tone = body.tone.trim();

    if (!allowedTones.includes(tone)) {
      return res.status(400).json({
        error: `tone must be one of: ${allowedTones.join(", ")}`,
      });
    }

    try {
      const answer = await generateReply({ customerName, complaint, tone });
      const response = typeof answer === "string" ? answer.trim() : "";

      if (!response) {
        throw new Error("The AI service returned an empty answer");
      }

      return res.status(200).json({ response });
    } catch (error) {
      console.error("Support generation failed", {
        status: typeof error?.status === "number" ? error.status : "unknown",
      });

      return res.status(502).json({
        error: "The AI service could not generate a reply. Please try again.",
      });
    }
  });

  app.use((error, req, res, next) => {
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({
        error: "Request body must contain valid JSON",
      });
    }

    if (error.type === "entity.too.large") {
      return res.status(400).json({ error: "Request body is too large" });
    }

    console.error("Request processing failed");
    return res.status(500).json({ error: "An unexpected server error occurred" });
  });

  return app;
}
