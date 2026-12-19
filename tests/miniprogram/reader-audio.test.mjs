import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { roleplayScenarios as originals } from "../../src/roleplay/scenarios.ts";

const require = createRequire(import.meta.url);
const {
  readerAudio,
  readerPassages,
  roleplayScenarios,
} = require("../../miniprogram/lib/core");
const manifest = require("../../src/reader/audio-manifest.json");

test("mini reader keeps every text and URL without synthesis metadata", () => {
  assert.deepEqual(readerAudio, {
    entries: manifest.entries.map(({ text, url }) => ({ text, url })),
  });
  const narration = new Map(readerAudio.entries.map((r) => [r.text, r.url]));
  for (const passage of readerPassages) {
    for (const { en } of passage.sentences) {
      assert.ok(narration.get(en), `Missing audio for ${passage.id}: ${en}`);
    }
  }
});

test("the mini scene list and chat preserve every displayed field without the server prompts", (t) => {
  let page;
  let title;
  globalThis.Page = (definition) => {
    page = {
      ...definition,
      setData(patch) {
        Object.assign(this.data, patch);
      },
    };
  };
  globalThis.wx = {
    getStorageSync: () => "",
    setNavigationBarTitle: (options) => {
      title = options.title;
    },
  };
  t.after(() => {
    delete globalThis.Page;
    delete globalThis.wx;
  });
  require("../../miniprogram/pages/ai/index.js");
  page.onShow();
  assert.equal(page.data.guest, true);
  const groups = page.data.groups;
  assert.deepEqual(
    groups.map((g) => g.title),
    ["生活场景", "职场场景"],
  );
  for (const [index, category] of ["daily", "work"].entries()) {
    assert.deepEqual(
      groups[index].items,
      originals
        .filter((scene) => scene.category === category)
        .map((scene) => ({
          id: scene.id,
          title: scene.titleZh,
          goal: scene.goalZh,
          level: scene.level,
          partner: scene.partner.name,
        })),
    );
  }
  require("../../miniprogram/pages/chat/index.js");
  assert.equal(roleplayScenarios.length, originals.length);
  for (const scene of originals) {
    // Mark each goal separately so a wrong objective id cannot pass.
    for (const goal of scene.objectives) {
      page.show({
        scenarioId: scene.id,
        objectives: { [goal.id]: "likely_met" },
        turns: [],
      });
      assert.equal(title, scene.titleZh);
      assert.deepEqual(page.data.scenario, {
        title: scene.titleZh,
        goal: scene.goalZh,
        partner: scene.partner.name,
        expressions: scene.keyExpressions,
      });
      assert.deepEqual(
        page.data.objectives,
        scene.objectives.map(({ id, zh }) => ({
          zh,
          met: id === goal.id,
        })),
      );
    }
  }
  for (const scene of roleplayScenarios) {
    assert.deepEqual(Object.keys(scene.partner), ["name"]);
    assert.ok(!("learnerRoleEn" in scene || "starterEn" in scene));
    for (const goal of scene.objectives) assert.ok(!("en" in goal));
  }
});
