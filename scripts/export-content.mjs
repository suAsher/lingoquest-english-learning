/** Copies the learning content the mini program downloads into the built site under /content/. */
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "dist/content");
mkdirSync(resolve(out, "listen"), { recursive: true });
mkdirSync(resolve(out, "vocab"), { recursive: true });
copyFileSync(
  resolve(root, "src/vocab/data/words.json"),
  resolve(out, "vocab/words.json"),
);
let stories = 0;
for (const name of readdirSync(resolve(root, "src/listen/data")).filter(
  (file) => file.endsWith(".json"),
)) {
  copyFileSync(
    resolve(root, "src/listen/data", name),
    resolve(out, "listen", name),
  );
  stories += 1;
}
process.stdout.write(
  `Exported mini program content: words and ${stories} storylines.\n`,
);
