import { createApp } from "./app.js";
import { agent, searchTool } from "./agent.js";
import { createResearcher } from "./research.js";

const port = Number(process.env.PORT || 3003);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}
const app = createApp(createResearcher(agent, searchTool.name));
app.listen(port, () => {
  console.log(`Career research API running at http://localhost:${port}`);
});
