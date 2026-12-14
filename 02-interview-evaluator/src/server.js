import { createApp } from "./app.js";
import { createEvaluator } from "./evaluator.js";
import { llm } from "./llm.js";

const port = Number(process.env.PORT || 3002);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}

const app = createApp(createEvaluator(llm));
app.listen(port, () => {
  console.log(`Interview evaluator API running at http://localhost:${port}`);
});
