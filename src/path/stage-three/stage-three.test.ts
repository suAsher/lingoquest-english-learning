import { describe, expect, it } from "vitest";
import { stageThreeUnits } from "./index";
import { stageThreeClipGroups } from "../../feed/content/stage-three";

const words = (text: string) => text.trim().split(/\s+/).length;
describe("original connected-communication curriculum", () => {
  it("progresses through six complete units with longer original reading", () => {
    expect(stageThreeUnits.map((u) => u.day)).toEqual([21, 22, 23, 24, 25, 26]);
    const ids: string[] = [];
    for (const unit of stageThreeUnits) {
      expect(unit.words).toHaveLength(6);
      expect(unit.words.filter((word) => word.kind === "word")).toHaveLength(4);
      expect(unit.course.slides).toHaveLength(3);
      expect(unit.course.checks).toHaveLength(6);
      expect(unit.scenario.steps).toHaveLength(4);
      expect(
        unit.scenario.steps.slice(2).every((s) => s.acceptedAnswers?.length),
      ).toBe(true);
      expect(unit.speaking.seconds).toBe(90);
      expect(unit.study.paragraphs).toHaveLength(4);
      const count = words(unit.study.paragraphs.map((p) => p.en).join(" "));
      expect(count).toBeGreaterThanOrEqual(100);
      expect(count).toBeLessThanOrEqual(140);
      expect(unit.study.grammar).toHaveLength(2);
      expect(
        unit.study.grammar.every((g) => g.contrast && g.examples.length >= 2),
      ).toBe(true);
      expect(unit.study.retellCues.length).toBeGreaterThanOrEqual(4);
      expect(unit.study.transferPrompt.length).toBeGreaterThan(10);
      expect(new Set(unit.course.checks.map((q) => q.type))).toEqual(
        new Set(["choice", "listen", "build"]),
      );
      for (const check of unit.course.checks) {
        expect(
          check.type === "build" ? check.options.join(" ") : check.options,
        ).toEqual(
          check.type === "build"
            ? check.answer
            : expect.arrayContaining([check.answer]),
        );
      }
      expect(unit.course.phraseIds).toEqual(unit.words.map((w) => w.id));
      expect(unit.scenario.phraseIds).toEqual(unit.course.phraseIds);
      ids.push(
        ...unit.words.map((w) => w.id),
        ...unit.course.checks.map((c) => c.id),
        ...unit.scenario.steps.map((s) => s.id),
      );
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("provides eighteen distinct, short, coherent dialogue scripts", () => {
    expect(stageThreeClipGroups).toHaveLength(6);
    const triples: string[] = [];
    for (const group of stageThreeClipGroups) {
      const unit = stageThreeUnits.find((u) => u.id === group.unitId)!;
      expect(unit).toBeDefined();
      expect(group.clips).toHaveLength(3);
      group.clips.forEach((clip, index) => {
        const target = unit.words[index === 0 ? 4 : index === 1 ? 5 : 0];
        const middle = index === 2 ? target.example : target.english;
        for (const sentence of [clip.first[0], middle, clip.last[0]])
          expect(words(sentence)).toBeLessThanOrEqual(12);
        expect(new Set([target.english, ...clip.wrong]).size).toBe(3);
        expect(clip.first[1] && clip.last[1] && clip.explanation).toBeTruthy();
        triples.push([clip.first[0], middle, clip.last[0]].join("|"));
      });
    }
    expect(new Set(triples).size).toBe(18);
  });
});
