/** Validate the authored listening storylines and write the small catalog the app shell loads. */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ORDER = [
  "work",
  "city",
  "trip",
  "campus",
  "school",
  "friends",
  "health",
  "community",
  "career",
  "ideas",
];
const VOICES = new Set([
  "Samantha",
  "Karen",
  "Moira",
  "Tessa",
  "Daniel",
  "Rishi",
]);
const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
const UNSAFE = /[\u0000-\u001f]/;
const tokens = (text) =>
  (text.match(WORD) ?? []).map((word) => word.toLowerCase().replace(/’/g, "'"));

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
    if (!["L1", "L2", "L3"].includes(episode.level)) fail(`${tag} level`);
    for (const line of episode.lines) {
      if (!who.has(line.who) || !line.en || !line.zh) fail(`${tag} line`);
      if (line.en.length > 160 || UNSAFE.test(line.en))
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

/** Drills, speaking tasks and stage checks must line up with the storyline they extend. */
export function checkExtras(story, extras) {
  const fail = (message) => {
    throw new Error(`${story.id} extras: ${message}`);
  };
  if (extras.id !== story.id) fail("id differs");
  if (extras.episodes.length !== story.episodes.length) fail("episode count");
  const who = new Set(story.characters.map((item) => item.id));
  extras.episodes.forEach((extra, index) => {
    const episode = story.episodes[index];
    const tag = `episode ${index + 1}`;
    if (extra.n !== episode.n || extra.patterns.length !== 3)
      fail(`${tag} shape`);
    extra.patterns.forEach((drill, pi) => {
      if (drill.situations.length !== 2 || !drill.frame.length)
        fail(`${tag} drill shape`);
      for (const text of [
        ...episode.patterns[pi].examples.map((item) => item.en),
        ...drill.situations.map((item) => item.sample),
      ]) {
        if (text.length > 160 || UNSAFE.test(text)) fail(`${tag} unsafe text`);
        if (!drill.frame.every((word) => tokens(text).includes(word)))
          fail(`${tag} frame ${drill.frame} missing in "${text}"`);
      }
    });
    if (extra.speak.length !== 2) fail(`${tag} speak`);
    for (const item of extra.speak) {
      if (
        UNSAFE.test(item.qEn + item.sample) ||
        item.qEn.length > 160 ||
        item.sample.length > 200
      )
        fail(`${tag} unsafe speak text`);
      if (!item.keywords.every((word) => tokens(item.sample).includes(word)))
        fail(`${tag} speak keywords`);
    }
    if (
      extra.retell.sample.length > 500 ||
      UNSAFE.test(extra.retell.sample) ||
      !extra.retell.keywords.every((word) =>
        tokens(extra.retell.sample).includes(word),
      )
    )
      fail(`${tag} retell`);
  });
  const afters = extras.checks.map((check) => check.after);
  if (
    afters.some((after, index) => index > 0 && after <= afters[index - 1]) ||
    afters.some(
      (after) => !story.episodes.some((episode) => episode.n === after),
    )
  )
    fail("checks must follow existing episodes in ascending order");
  for (const check of extras.checks) {
    if (check.questions.length !== 4) fail("check questions");
    for (const question of check.questions)
      if (question.options.length !== 3 || question.answer !== 0)
        fail("check question shape (correct option first)");
    for (const line of check.lines)
      if (
        !who.has(line.who) ||
        !line.en ||
        line.en.length > 160 ||
        UNSAFE.test(line.en)
      )
        fail("check line");
  }
  return extras;
}

export function buildCatalog(stories, extras = {}) {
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
    checks: (extras[story.id]?.checks ?? []).map((check) => ({
      after: check.after,
      level: check.level,
      titleZh: check.titleZh,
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
  const extras = {};
  for (const id of sorted) {
    const story = JSON.parse(
      await readFile(resolve(folder, `${id}.json`), "utf8"),
    );
    if (story.id !== id) throw new Error(`${id}: file name and id differ`);
    stories.push(checkStory(story));
    extras[id] = checkExtras(
      story,
      JSON.parse(
        await readFile(resolve(root, `src/listen/extras/${id}.json`), "utf8"),
      ),
    );
  }
  // Compact on purpose: formatters must not rewrite a generated file.
  const serialized = JSON.stringify(buildCatalog(stories, extras)) + "\n";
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
    console.log(
      `Verified ${stories.length} storylines, ${episodes} episodes, ${Object.values(extras).reduce((sum, item) => sum + item.checks.length, 0)} stage checks.`,
    );
  } else {
    await writeFile(target, serialized);
    console.log(
      `Wrote catalog: ${stories.length} storylines, ${episodes} episodes.`,
    );
  }
}
