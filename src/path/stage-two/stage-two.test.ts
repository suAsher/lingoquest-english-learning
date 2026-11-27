import { describe, expect, it } from "vitest";
import { stageTwoUnits } from "./index";
import { stageTwoClipGroups } from "../../feed/content/stage-two";

const wordCount = (text: string) =>
  text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)?.length ?? 0;
const expectedIds = [
  "present-actions",
  "quantity",
  "past-events",
  "future-plans",
  "comparisons",
  "requests-advice",
];

describe("original sentence-building curriculum", () => {
  it("contains six ordered, complete study units with substantial bilingual reading", () => {
    expect(stageTwoUnits.map((unit) => unit.id)).toEqual(expectedIds);
    expect(stageTwoUnits.map((unit) => unit.day)).toEqual([
      15, 16, 17, 18, 19, 20,
    ]);
    const cardIds: string[] = [];
    for (const unit of stageTwoUnits) {
      expect(unit.words).toHaveLength(6);
      expect(unit.words.filter((word) => word.kind === "word")).toHaveLength(4);
      expect(
        unit.words.filter((word) => word.kind === "expression"),
      ).toHaveLength(2);
      for (const word of unit.words) {
        expect(word.id).toMatch(new RegExp(`^path-${unit.id}-`));
        expect(word.english.length).toBeGreaterThan(1);
        expect(word.meaning).toMatch(/[\u4e00-\u9fff]/);
        expect(word.translation).toMatch(/[\u4e00-\u9fff]/);
        expect(word.example.length).toBeGreaterThan(word.english.length / 2);
        cardIds.push(word.id);
      }
      expect(unit.study.paragraphs).toHaveLength(3);
      const count = wordCount(
        unit.study.paragraphs.map((paragraph) => paragraph.en).join(" "),
      );
      expect(count).toBeGreaterThanOrEqual(60);
      expect(count).toBeLessThanOrEqual(90);
      expect(
        unit.study.paragraphs.every((paragraph) => paragraph.zh.length > 10),
      ).toBe(true);
      expect(unit.study.grammar).toHaveLength(2);
      for (const grammar of unit.study.grammar) {
        expect(grammar.examples.length).toBeGreaterThanOrEqual(2);
        expect(grammar.contrast?.wrong).not.toBe(grammar.contrast?.correct);
        expect(grammar.contrast?.reason.length).toBeGreaterThan(10);
      }
      expect(unit.study.retellCues.length).toBeGreaterThanOrEqual(3);
      expect(unit.study.transferPrompt.length).toBeGreaterThan(15);
      expect(unit.speaking.seconds).toBe(60);
      expect(unit.speaking.checklist.length).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(cardIds).size).toBe(36);
  });

  it("has six checks and four role-based turns with explicit finite input examples", () => {
    const correctPositions = new Set<number>();
    for (const unit of stageTwoUnits) {
      expect(unit.course.slides).toHaveLength(3);
      expect(unit.course.checks).toHaveLength(6);
      expect(new Set(unit.course.checks.map((check) => check.id)).size).toBe(6);
      expect(unit.course.checks.map((check) => check.type)).toEqual(
        expect.arrayContaining(["choice", "listen", "build"]),
      );
      expect(
        unit.course.checks.some((check) => check.prompt.includes("短文")),
      ).toBe(true);
      for (const check of unit.course.checks) {
        expect(check.explanation.length).toBeGreaterThan(12);
        expect(check.options.length).toBeGreaterThanOrEqual(3);
        if (check.type === "build")
          expect(check.options.join(" ")).toBe(check.answer);
        else expect(check.options).toContain(check.answer);
      }
      expect(unit.course.phraseIds).toEqual(unit.words.map((word) => word.id));
      expect(unit.scenario.phraseIds).toEqual(unit.course.phraseIds);
      expect(unit.scenario.subtitle).toContain("角色卡");
      expect(unit.scenario.steps).toHaveLength(4);
      for (const [index, step] of unit.scenario.steps.entries()) {
        correctPositions.add(
          step.options.findIndex((option) => option.correct),
        );
        expect(step.options.filter((option) => option.correct)).toHaveLength(1);
        expect(
          step.options.every((option) => option.reply && option.explanation),
        ).toBe(true);
        if (index >= 2) {
          expect(step.acceptedAnswers?.length).toBeGreaterThanOrEqual(2);
          expect(step.acceptedAnswers).toContain(
            step.options.find((option) => option.correct)?.text,
          );
        }
      }
    }
    expect([...correctPositions].sort()).toEqual([0, 1, 2]);
  });

  it("pairs every unit with three natural short scripts and distinct plausible alternatives", () => {
    expect(stageTwoClipGroups.map((group) => group.unitId)).toEqual(
      expectedIds,
    );
    const triples: string[] = [];
    for (const group of stageTwoClipGroups) {
      const unit = stageTwoUnits.find((item) => item.id === group.unitId)!;
      expect(group.clips).toHaveLength(3);
      for (const [index, clip] of group.clips.entries()) {
        const target = unit.words[index === 0 ? 4 : index === 1 ? 5 : 0];
        const line = index === 2 ? target.example : target.english;
        for (const utterance of [clip.first[0], line, clip.last[0]]) {
          expect(wordCount(utterance)).toBeLessThanOrEqual(12);
          expect(wordCount(utterance)).toBeGreaterThan(2);
        }
        expect(new Set([...clip.wrong, target.english]).size).toBe(3);
        expect(clip.first[1]).toMatch(/[\u4e00-\u9fff]/);
        expect(clip.last[1]).toMatch(/[\u4e00-\u9fff]/);
        expect(clip.explanation.length).toBeGreaterThan(15);
        triples.push([clip.first[0], line, clip.last[0]].join("|"));
      }
    }
    expect(new Set(triples).size).toBe(18);
  });
});
