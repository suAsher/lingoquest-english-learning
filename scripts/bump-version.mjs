/** Sets the product version in all seven places. node scripts/bump-version.mjs 0.38.0 */
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error("用法 node scripts/bump-version.mjs 0.38.0");
  process.exit(2);
}
const path = (name) => new URL("../" + name, import.meta.url);
const read = (name) => readFileSync(path(name), "utf8");
const current = JSON.parse(read("package.json")).version;
const files = [
  ["package.json", 1],
  ["server/package.json", 1],
  ["miniprogram/config.js", 1],
  // Dependencies can carry the same number further down.
  ["package-lock.json", 2],
  ["server/package-lock.json", 2],
];
const changed = files.map(([name, places]) => {
  const text = read(name);
  const head = text.slice(0, 600);
  const parts = head.split(`"${current}"`);
  if (parts.length !== places + 1)
    throw new Error(
      `${name} 开头应有 ${places} 处 ${current}，没有改动任何文件`,
    );
  return [name, parts.join(`"${version}"`) + text.slice(600)];
});
for (const [name, text] of changed) writeFileSync(path(name), text);
console.log(`${current} -> ${version}`);
