/** Export original reader passages for local macOS speech synthesis (see create-practice-audio.py). */
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const revision = "reader-aac-v1";
const normalize = (text) => text.normalize("NFKC").replace(/\s+/g, " ").trim();

export function buildReaderAudioManifest(passages) {
  if (!Array.isArray(passages) || passages.length < 1 || passages.length > 200)
    throw new Error("Expected 1–200 original reader passages.");
  const ids = new Set();
  const entries = new Map();
  const add = (raw, voice) => {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 500)
      throw new Error("Every audio script must contain 1–500 characters.");
    const text = normalize(raw);
    if (entries.has(text)) return;
    const rate = 150;
    const id = createHash("sha256")
      .update(JSON.stringify({ text, voice, rate, revision }))
      .digest("hex")
      .slice(0, 24);
    entries.set(text, {
      id,
      text,
      voice,
      rate,
      url: `/media/reader/${id}.m4a`,
    });
  };
  for (const passage of passages) {
    if (
      !passage ||
      !/^[a-z][a-z0-9-]{0,79}$/.test(passage.id) ||
      ids.has(passage.id)
    )
      throw new Error("Unsafe or duplicate reader passage.");
    ids.add(passage.id);
    if (!Array.isArray(passage.sentences) || !passage.sentences.length)
      throw new Error("Missing passage sentences.");
    passage.sentences.forEach((sentence) => add(sentence.en, "Samantha"));
    passage.glossary.forEach((entry) => add(entry.term, "Samantha"));
  }
  return {
    revision,
    provenance:
      "Original LingoQuest passages; speech synthesized offline with Kokoro-82M (Apache 2.0), not human recordings.",
    units: [...ids],
    entries: [...entries.values()],
  };
}

async function main() {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: "custom",
  });
  try {
    const { readerPassages } = await server.ssrLoadModule(
      "/src/reader/content.ts",
    );
    const manifest = buildReaderAudioManifest(readerPassages);
    const serialized = JSON.stringify(manifest, null, 2) + "\n";
    if (process.argv.includes("--check")) {
      const saved = await readFile(
        resolve(root, "src/reader/audio-manifest.json"),
        "utf8",
      );
      if (saved !== serialized)
        throw new Error(
          "Reader audio manifest is stale. Re-export and render narration.",
        );
      for (const entry of manifest.entries) {
        const info = await stat(resolve(root, "public" + entry.url));
        if (!info.isFile() || info.size < 1000)
          throw new Error("Missing or empty reader narration: " + entry.url);
      }
      console.log(
        `Verified ${manifest.entries.length} bundled audio files for ${manifest.units.length} reader passages.`,
      );
      return;
    }
    await mkdir(resolve(root, "public/media/reader"), { recursive: true });
    await writeFile(
      resolve(root, "scripts/reader-audio-script.json"),
      serialized,
    );
    await writeFile(
      resolve(root, "src/reader/audio-manifest.json"),
      serialized,
    );
    console.log(
      `Exported ${manifest.entries.length} unique narrated lines across ${manifest.units.length} passages.`,
    );
  } finally {
    await server.close();
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
