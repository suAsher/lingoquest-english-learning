/**
 * Build the app's word file from the authored source.
 * Word lists and order: New General Service List 1.2 (ranks 1–2809) followed by the New
 * Academic Word List 1.2 (ranks 2810–3766, in NAWL frequency order), both by Browne,
 * Culligan & Phillips, CC BY-SA 4.0, https://www.newgeneralservicelist.com. NAWL entries use
 * the list's easy-English definitions where short enough and CMUdict-derived IPA; glosses and
 * example sentences are original to this project and shared under the same licence.
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WORD = /[A-Za-z\d]+(?:['’][A-Za-z\d]+)*/g;

export function buildVocabData(source) {
  if (!Array.isArray(source) || source.length !== 3766)
    throw new Error("Expected 2,809 NGSL + 957 NAWL entries.");
  const sentences = new Set();
  return source.map((entry, index) => {
    const tag = `#${index + 1} ${entry.w}`;
    if (entry.r !== index + 1) throw new Error(`${tag}: rank out of order`);
    for (const key of ["w", "ipa", "zh", "ex", "form", "exZh", "def"])
      if (
        typeof entry[key] !== "string" ||
        !entry[key] ||
        entry[key] !== entry[key].trim()
      )
        throw new Error(`${tag}: bad ${key}`);
    const tokens = entry.ex.match(WORD) ?? [];
    if (tokens.length < 4 || tokens.length > 12)
      throw new Error(`${tag}: example must have 4–12 words`);
    if (tokens.filter((token) => token === entry.form).length !== 1)
      throw new Error(`${tag}: form must appear exactly once`);
    if (entry.zh.length > 14 || entry.exZh.length > 40 || entry.ipa.length > 40)
      throw new Error(`${tag}: field too long`);
    if (sentences.has(entry.ex.toLowerCase()))
      throw new Error(`${tag}: duplicate example`);
    sentences.add(entry.ex.toLowerCase());
    if (entry.def.length > 90 || /[^\x20-\x7e]/.test(entry.def))
      throw new Error(`${tag}: definition must be short plain ASCII`);
    return [
      entry.w,
      entry.ipa,
      entry.zh,
      entry.ex,
      entry.form,
      entry.exZh,
      entry.def,
    ];
  });
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const source = JSON.parse(
    await readFile(
      resolve(root, "scripts/vocab-content/words-source.json"),
      "utf8",
    ),
  );
  const serialized = JSON.stringify(buildVocabData(source)) + "\n";
  const target = resolve(root, "src/vocab/data/words.json");
  if (process.argv.includes("--check")) {
    if ((await readFile(target, "utf8")) !== serialized)
      throw new Error(
        "Vocabulary data is stale. Run node scripts/build-vocab-data.mjs.",
      );
    console.log(`Verified ${source.length} vocabulary entries.`);
  } else {
    await writeFile(target, serialized);
    console.log(`Wrote ${source.length} vocabulary entries.`);
  }
}
