import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root));

test("apps that still show an old sentence keep its recording", () => {
  const retired = JSON.parse(read("scripts/retired-listen-audio.json"));
  assert.ok(retired.length > 20);
  for (const key of retired) {
    const [story, clip] = key.split("/");
    const [, n, pattern, example] = /^p(\d+)-(\d+)-(\d+)$/.exec(clip);
    const { episodes } = JSON.parse(read(`src/listen/data/${story}.json`));
    const { take } = episodes.find((item) => item.n === Number(n)).patterns[
      pattern
    ].examples[example];
    const audio = (name) => read(`public/media/listen/${story}/${name}.m4a`);
    assert.ok(!audio(clip).equals(audio(`${clip}v${take}`)), key);
  }
});
