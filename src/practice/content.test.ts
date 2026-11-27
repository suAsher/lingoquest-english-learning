import { describe, expect, it } from "vitest";
import { practiceUnits, practicePhrases, getPracticeUnit } from "./content";
import { pathPhrases } from "../path";
import { experiencePhrases } from "../experience/phrases";
import { adventurePhrases } from "../adventure/content";

describe("authored daily communication curriculum", () => {
  it("ships eleven goals and one integrated task with ordered prerequisites", () => {
    expect(practiceUnits).toHaveLength(12);
    expect(new Set(practiceUnits.map((unit) => unit.id)).size).toBe(12);
    for (const [index, unit] of practiceUnits.entries()) {
      expect(getPracticeUnit(unit.id)).toBe(unit);
      expect(unit.version).toBe(1);
      expect(unit.title.length).toBeGreaterThan(3);
      expect(unit.goal.length).toBeGreaterThan(10);
      for (const prerequisite of unit.prerequisites)
        expect(
          practiceUnits
            .slice(0, index)
            .some((item) => item.id === prerequisite),
        ).toBe(true);
    }
    expect(getPracticeUnit("unknown")).toBeUndefined();
  });

  it("registers only new phrases and resolves every turn to a core expression", () => {
    const previous = [
      ...pathPhrases,
      ...experiencePhrases,
      ...adventurePhrases,
    ];
    expect(new Set(practicePhrases.map((phrase) => phrase.id)).size).toBe(
      practicePhrases.length,
    );
    expect(
      practicePhrases.every(
        (phrase) => !previous.some((old) => old.id === phrase.id),
      ),
    ).toBe(true);
    expect(
      practicePhrases
        .filter((phrase) =>
          previous.some(
            (old) => old.english.toLowerCase() === phrase.english.toLowerCase(),
          ),
        )
        .map((phrase) => phrase.id),
    ).toEqual([]);
    const known = [...previous, ...practicePhrases];
    for (const unit of practiceUnits) {
      expect(unit.expressions.length).toBeGreaterThanOrEqual(2);
      expect(unit.expressions.length).toBeLessThanOrEqual(4);
      for (const expression of unit.expressions) {
        const word = known.find((item) => item.id === expression.phraseId);
        expect(word, expression.phraseId).toBeDefined();
        expect(word?.english).toBe(expression.english);
        expect(expression.tip.length).toBeGreaterThan(8);
      }
      for (const turn of [...unit.guided, ...unit.challenge, ...unit.transfer])
        expect(
          unit.expressions.some(
            (expression) => expression.phraseId === turn.phraseId,
          ),
        ).toBe(true);
      for (const expression of unit.expressions)
        expect(
          unit.transfer.some((turn) => turn.phraseId === expression.phraseId),
          `${unit.id}: delayed review for ${expression.phraseId}`,
        ).toBe(true);
    }
  });

  it.each(Array.from({ length: 12 }, (_, i) => i))(
    "unit %i has a complete lesson, real variants and specific self-checks",
    (index) => {
      const unit = practiceUnits[index];
      expect(unit).toBeDefined();
      expect(unit.dialogue.length).toBeGreaterThanOrEqual(6);
      expect(
        unit.dialogue.every(
          (line) =>
            line.en.length > 2 && line.zh.length > 1 && line.speaker.length > 0,
        ),
      ).toBe(true);
      expect(unit.listen.options).toContain(unit.listen.answer);
      expect(new Set(unit.listen.options).size).toBe(
        unit.listen.options.length,
      );
      expect(unit.listen.explanation.length).toBeGreaterThan(10);
      const tasks = [...unit.guided, ...unit.challenge, ...unit.transfer];
      expect(new Set(tasks.map((turn) => turn.id)).size).toBe(tasks.length);
      expect(new Set(tasks.map((turn) => turn.situation)).size).toBe(
        tasks.length,
      );
      for (const bank of [unit.guided, unit.challenge, unit.transfer]) {
        expect(bank.length).toBeGreaterThanOrEqual(2);
        for (const turn of bank) {
          expect(new Set(turn.accepted).size).toBeGreaterThanOrEqual(2);
          expect(turn.accepted.every((answer) => answer.length > 2)).toBe(true);
          expect(turn.intent.length).toBeGreaterThan(5);
          expect(turn.focus.length).toBeGreaterThan(8);
          expect(turn.omission.example.length).toBeGreaterThan(0);
          expect(turn.accepted).not.toContain(turn.omission.example);
          expect(turn.omission.reason.length).toBeGreaterThan(8);
          expect(turn.success.length).toBeGreaterThan(5);
        }
      }
      const trained = new Set(
        [...unit.guided, ...unit.challenge].map(
          (turn) => `${turn.partner}|${turn.intent}`,
        ),
      );
      expect(
        unit.transfer.every(
          (turn) => !trained.has(`${turn.partner}|${turn.intent}`),
        ),
      ).toBe(true);
    },
  );

  it("keeps one consistent definition when an expression appears in multiple units", () => {
    const expressions = practiceUnits.flatMap((unit) => unit.expressions);
    for (const expression of expressions) {
      const same = expressions.filter(
        (item) => item.phraseId === expression.phraseId,
      );
      expect(new Set(same.map((item) => item.english)).size).toBe(1);
      expect(new Set(same.map((item) => item.meaning)).size).toBe(1);
    }
  });
});
