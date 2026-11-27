import { createApp } from "./app.mjs";
import { readConfig } from "./config.mjs";

const config = readConfig();
const app = await createApp({ config });
let closing = false;
const shutdown = async () => {
  if (closing) return;
  closing = true;
  await app.close();
  process.exitCode = 0;
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
await app.listen({ host: config.host, port: config.port });
process.stdout.write(
  `LingoQuest API 0.14.0 listening on ${config.host}:${config.port}\n`,
);
