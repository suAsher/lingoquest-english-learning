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
    const [, kind, n, pattern, item] = /^([ps])(\d+)-(\d+)-(\d+)$/.exec(clip);
    const { episodes } = JSON.parse(
      read(`src/listen/${kind === "p" ? "data" : "extras"}/${story}.json`),
    );
    const { take } =
      episodes[n - 1].patterns[pattern][
        kind === "p" ? "examples" : "situations"
      ][item];
    const audio = (name) => read(`public/media/listen/${story}/${name}.m4a`);
    assert.ok(!audio(clip).equals(audio(`${clip}v${take}`)), key);
  }
});
