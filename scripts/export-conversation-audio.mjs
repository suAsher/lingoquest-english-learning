/** Export every reachable conversation line for local, offline narration. */
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const revision = "conversation-aac-v1";
export function buildConversationAudioManifest(lines, units = ["cafe", "directions", "appointment"]) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 2000)
    throw new Error("Expected 1–2000 original conversation lines.");
  if (!Array.isArray(units) || !units.length || units.length > 30 || new Set(units).size !== units.length || units.some(unit => typeof unit !== "string" || !/^[a-z][a-z-]{0,29}$/.test(unit)))
    throw new Error("Expected distinct safe narration collection names.");
  const entries = new Map();
  for (const raw of lines) {
    if (typeof raw !== "string" || !raw.trim() || raw.length > 500)
      throw new Error("Narration must contain 1–500 characters.");
    const text = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
    if (entries.has(text)) continue;
    const voice = "Samantha", rate = 150;
    const id = createHash("sha256").update(JSON.stringify({ text, voice, rate, revision })).digest("hex").slice(0, 24);
    entries.set(text, { id, text, voice, rate, url: `/media/conversation/${id}.m4a` });
  }
  return { revision, provenance: "Original LingoQuest scripts; speech synthesized offline with Kokoro-82M (Apache 2.0), not human recordings.", units: [...units], entries: [...entries.values()] };
}

async function main() {
  const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, watch: null, hmr: false }, appType: "custom" });
  try {
    const { getConversationNarration, conversationScenarios } = await server.ssrLoadModule("/src/conversation/content.ts");
    const { getCoachNarration } = await server.ssrLoadModule("/src/coach/content.ts");
    const { twistNarration } = await server.ssrLoadModule("/src/study/talk-twist.ts");
    const manifest = buildConversationAudioManifest([...getConversationNarration(), ...getCoachNarration(), ...twistNarration()], [...conversationScenarios.map(scene => scene.id), "expressions"]);
    const serialized = JSON.stringify(manifest, null, 2) + "\n";
    const target = resolve(root, "src/conversation/audio-manifest.json");
    if (process.argv.includes("--check")) {
      if (await readFile(target, "utf8") !== serialized)
        throw new Error("Conversation audio manifest is stale; re-export and generate narration.");
      for (const entry of manifest.entries) {
        const info = await stat(resolve(root, "public" + entry.url));
        if (!info.isFile() || info.size < 1000) throw new Error("Missing conversation narration: " + entry.url);
      }
      console.log(`Verified ${manifest.entries.length} narration files across ${manifest.units.length} conversation and expression collections.`);
      return;
    }
    await mkdir(resolve(root, "public/media/conversation"), { recursive: true });
    await writeFile(target, serialized);
    await writeFile(resolve(root, "scripts/conversation-audio-script.json"), serialized);
    console.log(`Exported ${manifest.entries.length} conversation narration lines.`);
  } finally { await server.close(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
