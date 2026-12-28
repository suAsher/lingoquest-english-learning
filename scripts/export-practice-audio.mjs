/** Export original practice scripts for local macOS speech synthesis. */
import { createHash } from "node:crypto";
import { writeFile, mkdir, readFile, stat } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const revision = "practice-aac-v1";
const normalize = (text) => text.normalize("NFKC").replace(/\s+/g, " ").trim();

export function buildPracticeAudioManifest(units) {
  if (!Array.isArray(units) || units.length < 1 || units.length > 100)
    throw new Error("Expected 1–100 original practice units.");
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
      url: `/media/practice/${id}.m4a`,
    });
  };
  for (const unit of units) {
    if (!unit || !/^[a-z][a-z0-9-]{0,79}$/.test(unit.id) || ids.has(unit.id))
      throw new Error("Unsafe or duplicate practice unit.");
    ids.add(unit.id);
    if (
      !Array.isArray(unit.dialogue) ||
      !unit.dialogue.length ||
      !Array.isArray(unit.expressions)
    )
      throw new Error("Missing authored dialogue or expressions.");
    unit.dialogue.forEach((line, index) =>
      add(line.en, index % 2 ? "Samantha" : "Daniel"),
    );
    unit.expressions.forEach((expression) =>
      add(expression.english, "Samantha"),
    );
    for (const kind of ["guided", "challenge", "transfer"]) {
      if (!Array.isArray(unit[kind]))
        throw new Error("Missing authored practice turns.");
      for (const turn of unit[kind]) {
        add(turn.partner, "Daniel");
        if (!Array.isArray(turn.accepted) || turn.accepted.length < 2)
          throw new Error("A practice turn needs two example responses.");
        turn.accepted.forEach((text) => add(text, "Samantha"));
      }
    }
  }
  return {
    revision,
    provenance:
      "Original LingoQuest scripts; speech synthesized offline with Kokoro-82M (Apache 2.0), not human recordings.",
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
    const { practiceUnits } = await server.ssrLoadModule(
      "/src/practice/content.ts",
    );
    const manifest = buildPracticeAudioManifest(practiceUnits);
    const serialized = JSON.stringify(manifest, null, 2) + "\n";
    if (process.argv.includes("--check")) {
      const saved = await readFile(
        resolve(root, "src/practice/audio-manifest.json"),
        "utf8",
      );
      if (saved !== serialized)
        throw new Error(
          "Practice audio manifest is stale. Re-export and render narration.",
        );
      for (const entry of manifest.entries) {
        const info = await stat(resolve(root, "public" + entry.url));
        if (!info.isFile() || info.size < 1000)
          throw new Error("Missing or empty practice narration: " + entry.url);
      }
      console.log(
        `Verified ${manifest.entries.length} bundled audio files for ${manifest.units.length} practice units.`,
      );
      return;
    }
    await mkdir(resolve(root, "public/media/practice"), { recursive: true });
    await writeFile(
      resolve(root, "scripts/practice-audio-script.json"),
      serialized,
    );
    await writeFile(
      resolve(root, "src/practice/audio-manifest.json"),
      serialized,
    );
    console.log(
      `Exported ${manifest.entries.length} unique narrated lines across ${manifest.units.length} units.`,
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
