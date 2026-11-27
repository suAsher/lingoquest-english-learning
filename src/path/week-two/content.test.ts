import { describe, expect, it } from "vitest";
import { weekTwoUnits } from "./index";
import { weekOneUnits } from "../week-one";
import { words as originalWords } from "../../learning/curriculum";
import { experiencePhrases } from "../../experience/phrases";

describe("second-week original foundation units", () => {
  it("provides seven consecutive units and 42 complete cards", () => {
    expect(weekTwoUnits.map((unit) => unit.day)).toEqual([
      8, 9, 10, 11, 12, 13, 14,
    ]);
    expect(weekTwoUnits.map((unit) => unit.id)).toEqual([
      "plans",
      "experiences",
      "health",
      "study",
      "work",
      "opinions",
      "storytelling",
    ]);
    const ids = weekTwoUnits.flatMap((unit) =>
      unit.words.map((word) => word.id),
    );
    expect(new Set(ids).size).toBe(42);
    for (const unit of weekTwoUnits) {
      expect(unit.words).toHaveLength(6);
      expect(
        unit.words.slice(0, 4).every((word) => !word.english.includes(" ")),
      ).toBe(true);
      expect(
        unit.words.slice(4).every((word) => word.english.includes(" ")),
      ).toBe(true);
      for (const word of unit.words)
        expect(
          Object.values(word).every(
            (value) => typeof value === "string" && value.trim(),
          ),
        ).toBe(true);
      expect(unit.minutes).toBeGreaterThanOrEqual(10);
      expect(unit.minutes).toBeLessThanOrEqual(15);
    }
  });
  it("connects original reading, listening and recall to the same vocabulary", () => {
    const positions: number[] = [];
    for (const unit of weekTwoUnits) {
      expect(unit.course.id).toBe(`path-${unit.id}`);
      expect(unit.course.slides).toHaveLength(3);
      expect(unit.course.checks.map((check) => check.type)).toEqual([
        "choice",
        "listen",
        "build",
        "choice",
      ]);
      expect(unit.course.phraseIds).toEqual(unit.words.map((word) => word.id));
      const readingWords = unit.course.slides[2].en.split(/\s+/).length;
      expect(readingWords).toBeGreaterThanOrEqual(50);
      expect(readingWords).toBeLessThanOrEqual(80);
      for (const check of unit.course.checks) {
        if (check.type === "build")
          expect(check.options.join(" ")).toBe(check.answer);
        else {
          expect(check.options).toContain(check.answer);
          positions.push(check.options.indexOf(check.answer));
        }
        expect(check.explanation.length).toBeGreaterThan(10);
      }
    }
    expect([...new Set(positions)].sort()).toEqual([0, 1, 2]);
  });
  it("moves from choosing replies to two typed conversational turns", () => {
    const ids: string[] = [];
    for (const unit of weekTwoUnits) {
      expect(unit.scenario.id).toBe(`path-${unit.id}`);
      expect(unit.scenario.steps).toHaveLength(4);
      expect(unit.scenario.phraseIds).toEqual(
        unit.words.map((word) => word.id),
      );
      unit.scenario.steps.forEach((step, index) => {
        ids.push(step.id);
        expect(step.options).toHaveLength(3);
        const right = step.options.filter((option) => option.correct);
        expect(right).toHaveLength(1);
        expect(
          step.options.every((option) => option.reply && option.explanation),
        ).toBe(true);
        if (index < 2) expect(step.acceptedAnswers).toBeUndefined();
        else {
          expect(step.acceptedAnswers!.length).toBeGreaterThanOrEqual(2);
          expect(step.acceptedAnswers).toContain(right[0].text);
        }
      });
      expect(unit.speaking.checklist).toHaveLength(3);
      expect(unit.speaking.seconds).toBeGreaterThanOrEqual(30);
      expect(unit.speaking.seconds).toBeLessThanOrEqual(60);
      expect(unit.speaking.modelAnswer.length).toBeGreaterThan(30);
    }
    expect(new Set(ids).size).toBe(28);
  });
  it("adds distinct cards instead of duplicating prior vocabulary entries", () => {
    const normalize = (value: string) =>
      value
        .toLowerCase()
        .replace(/[.,!?]/g, "")
        .trim();
    const earlier = new Set(
      [
        ...originalWords,
        ...experiencePhrases,
        ...weekOneUnits.flatMap((unit) => unit.words),
      ].map((word) => normalize(word.english)),
    );
    const later = weekTwoUnits
      .flatMap((unit) => unit.words)
      .map((word) => normalize(word.english));
    expect(later.filter((english) => earlier.has(english))).toEqual([]);
    expect(new Set(later).size).toBe(later.length);
  });
});

it("accepts directly expanded contractions in typed responses", () => {
  const expand = (text: string) =>
    text
      .replace(/\bI'm\b/g, "I am")
      .replace(/\bI've\b/g, "I have")
      .replace(/\bI'll\b/g, "I will")
      .replace(/\bI'd like\b/g, "I would like")
      .replace(/\bIt's\b/g, "It is")
      .replace(/\bThat's\b/g, "That is");
  for (const unit of weekTwoUnits)
    for (const step of unit.scenario.steps)
      for (const answer of step.acceptedAnswers ?? [])
        expect(step.acceptedAnswers).toContain(expand(answer));
});
