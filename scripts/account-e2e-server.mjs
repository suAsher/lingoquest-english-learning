import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join, resolve } from "node:path";
import { createApp } from "../server/app.mjs";
import { readConfig } from "../server/config.mjs";
import { reserveOwner } from "../server/owner.mjs";

const directory = process.env.LINGOQUEST_E2E_DIR;
if (!directory || !resolve(directory).includes("lingoquest-accounts-e2e-"))
  throw new Error("Run this harness through playwright.accounts.config.ts.");
const config = readConfig({
  NODE_ENV: "test",
  LINGOQUEST_ORIGIN: "http://localhost:4175",
  LINGOQUEST_DATABASE: join(directory, "accounts.sqlite"),
  LINGOQUEST_OWNER_EMAIL: "owner@accounts.example.test",
  LINGOQUEST_SESSION_SECRET: randomBytes(32).toString("hex"),
  LINGOQUEST_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
});
const app = await createApp({ config });
await reserveOwner(app.context, join(directory, "owner-activation.txt"));
await app.listen({ host: "127.0.0.1", port: 8787 });
const vite = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    ...(process.env.LINGOQUEST_E2E_PREVIEW === "1" ? ["preview"] : []),
    "--host",
    "localhost",
    "--port",
    "4175",
    "--strictPort",
  ],
  { stdio: "inherit" },
);
let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  vite.kill("SIGTERM");
  await app.close();
}
process.on("SIGINT", () => void close());
process.on("SIGTERM", () => void close());
vite.on("exit", (code) => {
  void close().finally(() => {
    process.exitCode = code ?? 0;
  });
});
