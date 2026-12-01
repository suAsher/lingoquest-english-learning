/** Validate the authored listening storylines and write the small catalog the app shell loads. */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ORDER = ["work", "city", "trip", "campus", "friends"];
const VOICES = new Set([
  "Samantha",
  "Karen",
  "Moira",
  "Tessa",
  "Daniel",
  "Rishi",
]);
const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

export function checkStory(story) {
  const fail = (message) => {
    throw new Error(`${story.id}: ${message}`);
  };
  if (!/^[a-z]{3,12}$/.test(story.id)) fail("bad id");
  const who = new Set(story.characters.map((item) => item.id));
  if (story.characters.some((item) => !VOICES.has(item.voice)))
    fail("unknown voice");
  if (new Set(story.characters.map((item) => item.voice)).size !== who.size)
    fail("voices must differ");
  story.episodes.forEach((episode, index) => {
    const tag = `episode ${index + 1}`;
    if (episode.n !== index + 1) fail(`${tag} out of order`);
    if (!["L1", "L2"].includes(episode.level)) fail(`${tag} level`);
    for (const line of episode.lines) {
      if (!who.has(line.who) || !line.en || !line.zh) fail(`${tag} line`);
      if (line.en.length > 160 || /[\u0000-\u001f]/.test(line.en))
        fail(`${tag} unsafe line`);
    }
    if (episode.questions.length !== 2) fail(`${tag} questions`);
    for (const question of episode.questions)
      if (
        question.options.length !== 3 ||
        ![0, 1, 2].includes(question.answer) ||
        !question.whyZh
      )
        fail(`${tag} question shape`);
    if (episode.dictation.length !== 3) fail(`${tag} dictation`);
    for (const item of episode.dictation) {
      const words = episode.lines[item.line]?.en.match(WORD) ?? [];
      for (const blank of item.blanks)
        if (words.filter((word) => word === blank).length !== 1)
          fail(`${tag} blank "${blank}"`);
    }
    if (episode.patterns.length !== 3) fail(`${tag} patterns`);
  });
  return story;
}

export function buildCatalog(stories) {
  return stories.map((story) => ({
    id: story.id,
    titleZh: story.titleZh,
    titleEn: story.titleEn,
    introZh: story.introZh,
    episodes: story.episodes.map((episode) => ({
      n: episode.n,
      titleZh: episode.titleZh,
      titleEn: episode.titleEn,
      level: episode.level,
      lines: episode.lines.length,
    })),
  }));
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const folder = resolve(root, "src/listen/data");
  const files = (await readdir(folder)).filter((name) =>
    name.endsWith(".json"),
  );
  const ids = files.map((name) => name.replace(/\.json$/, ""));
  const sorted = [
    ...ORDER.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !ORDER.includes(id)).sort(),
  ];
  const stories = [];
  for (const id of sorted) {
    const story = JSON.parse(
      await readFile(resolve(folder, `${id}.json`), "utf8"),
    );
    if (story.id !== id) throw new Error(`${id}: file name and id differ`);
    stories.push(checkStory(story));
  }
  const serialized = JSON.stringify(buildCatalog(stories), null, 1) + "\n";
  const target = resolve(root, "src/listen/catalog.json");
  const episodes = stories.reduce(
    (sum, story) => sum + story.episodes.length,
    0,
  );
  if (process.argv.includes("--check")) {
    if ((await readFile(target, "utf8")) !== serialized)
      throw new Error(
        "Listening catalog is stale. Run node scripts/build-listen-data.mjs.",
      );
    console.log(`Verified ${stories.length} storylines, ${episodes} episodes.`);
  } else {
    await writeFile(target, serialized);
    console.log(
      `Wrote catalog: ${stories.length} storylines, ${episodes} episodes.`,
    );
  }
}
