import { afterEach, expect, it } from "vitest";
import { createInitialProgress } from "./engine";
import {
  getLegacyProfileStorageKeys,
  getProfileStorageKey,
  loadProgressWithStatus,
  parseProgress,
  saveProgress,
  STORAGE_KEY,
} from "./storage";
import {
  applyConversationAction,
  createConversationState,
} from "../conversation/engine";
import { getLearningDays } from "./learning-days";
afterEach(() => localStorage.clear());
const profile = "7ec030da-6d0e-4578-9601-e5ab22c8fa84";
const oldSave = () => ({
  ...createInitialProgress(),
  version: 10,
  conversation: undefined,
});
it("isolates current writes while preserving v10 source bytes and old practice", () => {
  const raw = JSON.stringify(oldSave());
  localStorage.setItem("lingoquest.progress.v10", raw);
  const loaded = loadProgressWithStatus();
  expect(loaded.error).toBeNull();
  expect(loaded.progress.version).toBe(12);
  expect(loaded.progress.conversation).toBeUndefined();
  expect(loaded.progress.practice).toEqual(oldSave().practice);
  saveProgress(loaded.progress, loaded.progress);
  expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
  expect(localStorage.getItem("lingoquest.progress.v10")).toBe(raw);
  localStorage.setItem(
    "lingoquest.progress.v10",
    JSON.stringify({ ...oldSave(), name: "old window" }),
  );
  expect(loadProgressWithStatus().progress.name).toBe(loaded.progress.name);
});
it("migrates named profiles and refuses fallback from a corrupted new source", () => {
  const oldKey = `lingoquest.profile.${profile}.progress.v10`,
    raw = JSON.stringify(oldSave());
  localStorage.setItem(oldKey, raw);
  expect(getLegacyProfileStorageKeys(profile)[1]).toBe(oldKey);
  const loaded = loadProgressWithStatus(profile);
  saveProgress(loaded.progress, loaded.progress, profile);
  expect(getProfileStorageKey(profile)).toBe(
    `lingoquest.profile.${profile}.progress.v12`,
  );
  expect(localStorage.getItem(oldKey)).toBe(raw);
  localStorage.setItem(getProfileStorageKey(profile), "broken");
  expect(loadProgressWithStatus(profile).error).toBeTruthy();
  expect(() => saveProgress(loaded.progress, undefined, profile)).toThrow();
});
it("preserves valid new training in backups and never imports conversation evidence from old versions", () => {
  const progress = createInitialProgress();
  progress.conversation = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "baseline" },
    "2026-10-31",
  );
  expect(parseProgress(JSON.stringify(progress)).conversation).toEqual(
    progress.conversation,
  );
  expect(
    parseProgress(JSON.stringify({ ...progress, version: 10 })).conversation,
  ).toBeUndefined();
  expect(() =>
    parseProgress(
      JSON.stringify({
        ...progress,
        conversation: { ...progress.conversation, sequence: 999 },
      }),
    ),
  ).toThrow();
});
it("records real conversation response days without XP or visit credit", () => {
  let conversation = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "practice" },
    "2026-10-31",
  );
  const progress = createInitialProgress();
  expect(getLearningDays({ ...progress, conversation })).toEqual([]);
  conversation = applyConversationAction(
    conversation,
    {
      type: "spoken",
      sessionId: conversation.active!.id,
      nodeId: conversation.active!.nodeId,
      assessment: "unsure",
    },
    "2026-10-31",
  );
  expect(getLearningDays({ ...progress, conversation })).toEqual([
    "2026-10-31",
  ]);
  expect(progress.xp).toBe(0);
});
