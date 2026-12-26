/**
 * Lists the pattern questions whose fixed answer holds a day, a number, a person or a "not", so
 * that a similar question can be suggested without loading every episode. Checked by
 * src/study/focus.test.ts; run this after changing the listening data.
 */
import { readFileSync, writeFileSync } from "node:fs";

const read = (path) =>
  JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const DAYS =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:today|tomorrow|yesterday|tonight|morning|afternoon|evening|january|february|march|april|june|july|august|september|october|november|december)\b/i;
const NUMBERS =
  /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|\d+)\b/i;
const NOT = /\b(?:not|never|no|nobody|nothing|without)\b|n't\b/i;

export function focusItems() {
  const items = { time: [], number: [], negation: [] };
  for (const { id } of read("src/listen/catalog.json"))
    for (const { n, patterns } of read(`src/listen/data/${id}.json`).episodes)
      patterns.forEach(({ examples }, pattern) => {
        const text = examples[1].en;
        const entry = `${id}-${n}:${pattern}`;
        if (DAYS.test(text)) items.time.push(entry);
        if (NUMBERS.test(text)) items.number.push(entry);
        if (NOT.test(text)) items.negation.push(entry);
      });
  return items;
}

if (process.argv[1]?.endsWith("build-focus-items.mjs")) {
  const items = focusItems();
  writeFileSync(
    new URL("../src/study/focus-items.json", import.meta.url),
    JSON.stringify(items, null, 2) + "\n",
  );
  console.log(
    Object.entries(items)
      .map(([cause, list]) => `${cause} ${list.length}`)
      .join(", "),
  );
}
