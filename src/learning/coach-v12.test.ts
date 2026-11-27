import { expect, it } from "vitest";
import { createInitialProgress } from "./engine";
import {
  parseProgress,
  serializeProgress,
  STORAGE_KEY,
  getProfileStorageKey,
  getLegacyProfileStorageKeys,
} from "./storage";
import {
  applyConversationAction,
  createConversationState,
  getCurrentConversationTurn,
} from "../conversation/engine";
const old = () => ({
  ...createInitialProgress(),
  version: 11,
  coach: undefined,
});
it("migrates v11 real conversation evidence into isolated v12 without modifying source", () => {
  let c = applyConversationAction(
    createConversationState(),
    { type: "start", scenarioId: "cafe", kind: "practice" },
    "2026-11-06",
  );
  const at = { sessionId: c.active!.id, nodeId: c.active!.nodeId };
  c = applyConversationAction(
    c,
    { type: "modality", ...at, value: "write" },
    "2026-11-06",
  );
  c = applyConversationAction(
    c,
    {
      type: "submit",
      ...at,
      value: getCurrentConversationTurn(c.active!)!.choices[0].accepted[0],
    },
    "2026-11-06",
  );
  c = applyConversationAction(c, { type: "next", ...at }, "2026-11-06");
  const json = JSON.stringify({ ...old(), conversation: c });
  const p = parseProgress(json);
  expect(p.version).toBe(12);
  expect(p.coach!.evidence).toHaveLength(1);
  expect(p.conversation).toEqual(c);
  expect(JSON.parse(json).version).toBe(11);
  expect(parseProgress(serializeProgress(p))).toEqual(p);
});
it("keeps default/named prior keys in priority order and ignores forged coach data in old exports", () => {
  expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
  expect(getLegacyProfileStorageKeys()[0]).toBe("lingoquest.progress.v11");
  const id = "f0865a22-a312-44c5-8985-2df345987fd0";
  expect(getProfileStorageKey(id)).toContain(".v12");
  expect(getLegacyProfileStorageKeys(id).slice(0, 2)).toEqual([
    `lingoquest.profile.${id}.progress.v11`,
    `lingoquest.profile.${id}.progress.v10`,
  ]);
  expect(
    parseProgress(JSON.stringify({ ...old(), coach: { minutes: 999 } })).coach
      ?.evidence,
  ).toEqual([]);
});
it("rejects corrupt v12 coach and preserves prior v10 feature migration", () => {
  expect(() =>
    parseProgress(
      JSON.stringify({ ...createInitialProgress(), coach: { minutes: 999 } }),
    ),
  ).toThrow();
  const v10 = { ...old(), version: 10, conversation: { bad: true } };
  expect(parseProgress(JSON.stringify(v10)).conversation).toBeUndefined();
});
