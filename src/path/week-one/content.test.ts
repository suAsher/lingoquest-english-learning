import { describe, expect, it } from "vitest";
import { weekOneUnits } from "./index";

const unitIds = [
  "introductions",
  "preferences",
  "routine",
  "ordering",
  "shopping",
  "directions",
  "clarifying",
];
describe("original foundation week one", () => {
  it("accepts direct unambiguous expansions of typed contractions", () => {
    const expand = (answer: string) =>
      answer
        .replace(/\bI'm\b/g, "I am")
        .replace(/\bIt's\b/g, "It is")
        .replace(/\bI'd like\b/g, "I would like")
        .replace(/\bI'll\b/g, "I will")
        .replace(/\bThat's\b/g, "That is")
        .replace(/\bthat's\b/g, "that is");
    for (const unit of weekOneUnits) {
      for (const step of unit.scenario.steps) {
        if (!step.acceptedAnswers) continue;
        for (const answer of step.acceptedAnswers) {
          expect(step.acceptedAnswers).toContain(expand(answer));
        }
      }
    }
  });
  it("offers seven ordered original units with usable vocabulary and self-check speaking", () => {
    expect(weekOneUnits.map((u) => u.id)).toEqual(unitIds);
    expect(weekOneUnits.map((u) => u.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const allWords = weekOneUnits.flatMap((u) => u.words);
    expect(new Set(allWords.map((w) => w.id)).size).toBe(42);
    expect(new Set(allWords.map((w) => w.english.toLowerCase())).size).toBe(42);
    for (const u of weekOneUnits) {
      expect(u.words).toHaveLength(6);
      expect(u.words.slice(0, 4).every((w) => !w.english.includes(" "))).toBe(
        true,
      );
      expect(u.words.slice(4).every((w) => w.english.includes(" "))).toBe(true);
      for (const w of u.words) {
        expect(w.id.startsWith(`path-${u.id}-`)).toBe(true);
        expect(
          Object.values(w).every((v) => typeof v === "string" && v.trim()),
        ).toBe(true);
        expect(w.phonetic).toMatch(/^\/.+\/$/);
      }
      expect(u.minutes).toBeGreaterThanOrEqual(10);
      expect(u.minutes).toBeLessThanOrEqual(15);
      expect(u.speaking.checklist).toHaveLength(3);
      expect(u.speaking.seconds).toBeGreaterThanOrEqual(30);
      expect(u.speaking.seconds).toBeLessThanOrEqual(60);
      expect(u.speaking.modelAnswer.split(/\s+/).length).toBeGreaterThan(12);
    }
  });
  it("connects complete courses, active recall and four-turn conversations", () => {
    const positions: number[] = [];
    for (const u of weekOneUnits) {
      expect(u.course.id).toBe(`path-${u.id}`);
      expect(u.scenario.id).toBe(`path-${u.id}`);
      expect(u.course.slides).toHaveLength(3);
      expect(u.course.checks.map((c) => c.type)).toEqual([
        "choice",
        "listen",
        "build",
        "choice",
      ]);
      expect(u.course.phraseIds).toEqual(u.words.map((w) => w.id));
      expect(
        u.scenario.phraseIds.every((id) => u.words.some((w) => w.id === id)),
      ).toBe(true);
      expect(u.course.slides[2].en.split(/\s+/).length).toBeLessThanOrEqual(50);
      for (const c of u.course.checks) {
        if (c.type !== "build") expect(c.options).toContain(c.answer);
        if (c.type === "build") expect(c.options.join(" ")).toBe(c.answer);
        else positions.push(c.options.indexOf(c.answer));
        expect(c.explanation.length).toBeGreaterThan(12);
      }
      expect(u.scenario.steps).toHaveLength(4);
      u.scenario.steps.forEach((step, index) => {
        const correct = step.options.filter((o) => o.correct);
        expect(correct).toHaveLength(1);
        expect(step.options).toHaveLength(3);
        expect(
          step.options.every((o) => o.reply.trim() && o.explanation.trim()),
        ).toBe(true);
        if (index < 2) expect(step.acceptedAnswers).toBeUndefined();
        else {
          expect(step.acceptedAnswers!.length).toBeGreaterThanOrEqual(2);
          expect(step.acceptedAnswers).toContain(correct[0].text);
        }
      });
    }
    expect([...new Set(positions)].sort()).toEqual([0, 1, 2]);
  });
});
