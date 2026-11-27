import type { Word } from "../learning/types";
import { unit as unit0 } from "./content/introductions";
import { unit as unit1 } from "./content/drinks";
import { unit as unit2 } from "./content/directions";
import { unit as unit3 } from "./content/corrections";
import { unit as unit4 } from "./content/shopping";
import { unit as unit5 } from "./content/appointments";
import { unit as unit6 } from "./content/routines";
import { unit as unit7 } from "./content/preferences";
import { unit as unit8 } from "./content/help";
import { unit as unit9 } from "./content/stories";
import { unit as unit10 } from "./content/plans";
import { unit as unit11 } from "./content/everyday-mission";

export const practiceUnits = [
  unit0,
  unit1,
  unit2,
  unit3,
  unit4,
  unit5,
  unit6,
  unit7,
  unit8,
  unit9,
  unit10,
  unit11,
];
export const getPracticeUnit = (id: string) =>
  practiceUnits.find((unit) => unit.id === id);

/** Only newly authored expressions; shared legacy expressions retain their IDs. */
export const practicePhrases: Word[] = Array.from(
  new Map(
    practiceUnits
      .flatMap((unit) => unit.expressions)
      .filter((phrase) => phrase.phraseId.startsWith("practice-"))
      .map((phrase) => [
        phrase.phraseId,
        {
          id: phrase.phraseId,
          kind: "expression" as const,
          english: phrase.english,
          meaning: phrase.meaning,
          phonetic: "",
          example: phrase.english,
          translation: phrase.meaning,
        },
      ]),
  ).values(),
);
