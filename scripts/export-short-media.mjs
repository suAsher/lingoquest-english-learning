/** Export authored, typed lesson shorts for the offline local media renderer. */
import { createServer } from "vite";
import { writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const unitArt = {
  introductions: "greetings",
  preferences: "home",
  routine: "home",
  ordering: "food",
  shopping: "shop",
  directions: "map",
  clarifying: "study",
  plans: "calendar",
  experiences: "museum",
  health: "clinic",
  study: "study",
  work: "office",
  opinions: "greetings",
  storytelling: "map",
  "present-actions": "office",
  quantity: "shop",
  "past-events": "museum",
  "future-plans": "calendar",
  comparisons: "shop",
  "requests-advice": "clinic",
  "life-experiences": "museum",
  "past-interruptions": "home",
  "future-conditions": "calendar",
  "relative-details": "office",
  "reported-messages": "study",
  "connected-opinions": "greetings",
};
const palettes = ["pine", "lavender", "blue", "clay", "umber", "teal"];

/** Pure manifest validation also guards staged additions before invoking TTS. */
export function buildMediaManifest(source, { expectedUnitIds = [] } = {}) {
  if (!Array.isArray(source) || !source.length || source.length > 500)
    throw new Error("Expected 1–500 authored clips.");
  const ids = new Set();
  const manifest = source.map((clip, index) => {
    if (!clip || !/^[a-z][a-z0-9-]{0,79}$/.test(clip.id) || ids.has(clip.id))
      throw new Error("Unsafe or duplicate clip ID: " + clip.id);
    ids.add(clip.id);
    if (
      clip.seconds !== 18 ||
      !Array.isArray(clip.scenes) ||
      clip.scenes.length !== 3 ||
      clip.scenes.some(
        (scene, i) =>
          scene.start !== i * 6 ||
          scene.end !== (i + 1) * 6 ||
          typeof scene.en !== "string" ||
          !scene.en.trim() ||
          scene.en.trim().split(/\s+/).length > 12 ||
          typeof scene.zh !== "string" ||
          !scene.zh.trim(),
      )
    )
      throw new Error(
        "Unexpected caption timing or missing script: " + clip.id,
      );
    const unit = clip.id.replace(/^daily-/, "").replace(/-\d+$/, "");
    const expanded = clip.id.startsWith("daily-");
    if (expanded && !unitArt[unit])
      throw new Error("Unknown scene theme: " + clip.id);
    return {
      id: clip.id,
      palette: palettes[index % palettes.length],
      art: expanded ? unitArt[unit] : clip.id,
      title: expanded
        ? unit.replaceAll("-", " ").toUpperCase()
        : "EVERYDAY ENGLISH",
      lines: clip.scenes.map((scene) => scene.en),
      captions: clip.scenes.map((scene) => scene.zh),
    };
  });
  for (const unit of expectedUnitIds)
    for (const turn of [1, 2, 3])
      if (!ids.has(`daily-${unit}-${turn}`))
        throw new Error(`Missing authored clip: daily-${unit}-${turn}`);
  return manifest;
}

async function main() {
  const outputFlag = process.argv.indexOf("--output");
  if (outputFlag >= 0 && !process.argv[outputFlag + 1])
    throw new Error("--output requires a destination path.");
  const output =
    outputFlag < 0
      ? resolve(root, "scripts/expanded-short-media-script.json")
      : resolve(process.argv[outputFlag + 1]);
  const includeOriginal = process.argv.includes("--include-original");
  const server = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: "custom",
  });
  try {
    const { expandedClips } = await server.ssrLoadModule(
      "/src/feed/expanded-clips.ts",
    );
    const { clips } = await server.ssrLoadModule("/src/experience/content.ts");
    const { learningUnits } = await server.ssrLoadModule("/src/path/index.ts");
    const source = includeOriginal
      ? [...clips, ...expandedClips]
      : expandedClips;
    const manifest = buildMediaManifest(source, {
      expectedUnitIds: learningUnits.map((unit) => unit.id),
    });
    await writeFile(output, JSON.stringify(manifest, null, 2) + "\n");
    console.log(
      `Exported ${manifest.length} original scripts (${manifest.length * 18}s) to ${output}`,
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
