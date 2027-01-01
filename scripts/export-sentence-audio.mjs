/**
 * Lists the recordings of 中英拆句: every prepared sentence and the answers of its practice. A file is
 * named after its text and voice, so a changed sentence gets a new file and published apps keep
 * the one they show.
 */
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { outputFiles } = await build({
  stdin: {
    contents:
      'export { lessons, openLesson } from "./src/sentence/library.ts";',
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const { lessons, openLesson } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].text).toString("base64")
);
// At the usual pace the speech checker lost a word of these, such as the second "I" of "I wish I had".
const SLOWER =
  /^(?:I wish I had |The door was opened by him|Which stop should I|I haven't seen a movie for)/;
/** Said in full only by the other voice. */
const OTHER = "Excuse me, how do I get to the subway station?";
const found = new Map();
lessons.forEach((lesson, at) => {
  // Two voices take turns, a sentence and its practice in one of them.
  const own = at % 2 ? "Daniel" : "Samantha";
  const { practiceItems } = openLesson(lesson.id);
  for (const text of [lesson.en, ...practiceItems.map(({ en }) => en)]) {
    if (found.has(text)) continue;
    const slower = SLOWER.test(text);
    const voice = slower ? "Daniel" : text === OTHER ? "Samantha" : own;
    const id = createHash("sha256")
      .update(`sentence|${voice}|${text}`)
      .digest("hex")
      .slice(0, 24);
    found.set(text, {
      id,
      text,
      voice,
      rate: slower ? 145 : 150,
      url: `/media/sentence/${id}.m4a`,
    });
  }
});
const entries = [...found.values()];
const save = (path, value) =>
  writeFileSync(resolve(root, path), JSON.stringify(value, null, 2) + "\n");
save("scripts/sentence-audio-script.json", { units: lessons.length, entries });
save(
  "src/sentence/audio-manifest.json",
  Object.fromEntries(entries.map(({ text, id }) => [text, id])),
);
console.log(`${entries.length} recordings listed.`);
