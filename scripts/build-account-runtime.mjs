import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
await build({
  stdin: {
    contents:
      'export { parseProgress, serializeProgress } from "./src/learning/storage.ts"; export { createInitialProgress } from "./src/learning/engine.ts"; export { usageOf } from "./src/study/usage.ts"; export { addDays } from "./src/vocab/engine.ts";',
    resolveDir: root,
    loader: "ts",
    sourcefile: "progress-validator-entry.ts",
  },
  outfile: resolve(root, "server/runtime/progress-validator.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: false,
});
process.stdout.write(
  "Built server progress validation from the existing learning schema.\n",
);
await build({
  entryPoints: [resolve(root, "src/scripts/model.ts")],
  outfile: resolve(root, "server/runtime/scripts-validator.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: false,
});
process.stdout.write(
  "Built server personal-script validation from the shared schema.\n",
);
await build({
  entryPoints: [resolve(root, "src/roleplay/runtime.ts")],
  outfile: resolve(root, "server/runtime/roleplay-validator.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: false,
});
process.stdout.write(
  "Built server role-play validation from the shared schema.\n",
);
await build({
  entryPoints: [resolve(root, "src/sentence/runtime.ts")],
  outfile: resolve(root, "server/runtime/sentence-validator.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: false,
});
process.stdout.write(
  "Built server sentence-analysis checks from the shared schema.\n",
);
