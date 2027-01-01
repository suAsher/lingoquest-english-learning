/** From the report on the trial version 0.56.0: sentences that are right pass, and say so. */
import { describe, expect, it } from "vitest";
import { applyEvidence, type EvidenceState } from "../learning/evidence";
import { createInitialProgress } from "../learning/engine";
import { scriptReport } from "../scripts/report";
import { growthReport } from "./growth";
import { checkNegotiation } from "./negotiate-check";
import { checkUse } from "./use";

describe("a sentence with a saved phrase", () => {
  const check = (text: string, term = "show her around") =>
    checkUse(term, text, "Let me show her around.");
  it.each([
    "I have shown her around.",
    "I've shown her around.",
    "I have shown her around the new office.",
    "I showed her around.",
    "I'll show her around.",
    "I will show her around.",
    "I showed her around yesterday.",
    "Please show her around.",
    "Tom showed her around.",
  ])("%s", (text) => expect(check(text).ok).toBe(true));
  it.each([
    ["I have show her around.", "shown"],
    ["Did he showed her around?", "应该是 show"],
    ["Show her around.", "完整"],
    ["Her around.", "还没有用到"],
  ])("%s → %s", (text, says) => {
    const { ok, message } = check(text);
    expect(ok).toBe(false);
    expect(message).toContain(says);
  });
  it("knows a whole short sentence from a bare word", () => {
    expect(check("I'm nervous.", "nervous").ok).toBe(true);
    expect(check("She laughed.", "laugh").ok).toBe(true);
    expect(check("Take care of him.", "take care of").ok).toBe(true);
    expect(check("Be on time.", "on time").ok).toBe(true);
    expect(check("An umbrella.", "umbrella").ok).toBe(false);
    expect(check("A long way.", "long way").ok).toBe(false);
  });
});

it("a date in figures that can be read two ways is asked about", () => {
  const { same, unsure } = scriptReport(
    "Our trip starts on July 4, 2027.",
    "Our trip starts on 7/4/2027.",
  );
  expect(same).toBe(true);
  expect(unsure.join()).toContain("7 月 4 日，也可以读成 4 月 7 日");
  // Thirteen is no month, so there is nothing to ask.
  expect(
    scriptReport("Due on July 13, 2027.", "Due on 13/7/2027.").unsure,
  ).toEqual([]);
});

it("every box of the client's message names another month", () => {
  for (const part of ["reason", "date", "accept"] as const) {
    const { verdict, message } = checkNegotiation(
      part,
      "Would July 17 work for you?",
    );
    expect(verdict).toBe("conflict");
    expect(message).toContain("7 月 17 日");
  }
});

it("growth says how many were done and how each was done", () => {
  let evidence: EvidenceState | undefined;
  const note = (i: number, aid?: "early" | "text") => {
    evidence = applyEvidence(
      evidence,
      {
        type: "answer",
        id: `work-${1 + (i >> 1)}`,
        slot: `b${i % 2}`,
        ok: true,
        aids: aid ? [aid] : [],
      },
      new Date(2027, 0, 1, 10, i).toISOString(),
    );
  };
  for (let i = 0; i < 10; i += 1)
    note(i, i < 5 ? undefined : i < 8 ? "early" : "text");
  const { listen } = growthReport(
    { ...createInitialProgress(), evidence },
    "2027-01-01",
    "week",
  ).groups;
  expect(listen.lines).toEqual([
    "共练习 10 题",
    "独立作答 5 题，第一次答对 5 题",
    "提前选择 3 题，借助原文 2 题",
  ]);
});
