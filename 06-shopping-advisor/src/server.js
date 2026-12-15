import { createApp } from "./app.js";
import { agent } from "./agent.js";
import { createAssistant } from "./runtime.js";

const port = Number(process.env.PORT ?? 3006);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535");
createApp(createAssistant(agent, { requireTools: false }), "/shopping/chat").listen(port, () => console.log("Listening on http://localhost:" + port));
