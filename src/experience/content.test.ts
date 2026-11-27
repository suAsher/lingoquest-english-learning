import { describe, expect, it } from "vitest";
import { clips, scenarios, microCourses, experiencePhrases } from "./content";

describe("original everyday English experience content", () => {
  it("varies correct-answer positions across each choice experience", () => {
    const clipPositions = clips.map((clip) =>
      clip.challenge.options.indexOf(clip.challenge.answer),
    );
    const scenarioPositions = scenarios.flatMap((scenario) =>
      scenario.steps
        .filter((step) => !step.acceptedAnswers)
        .map((step) => step.options.findIndex((option) => option.correct)),
    );
    const coursePositions = microCourses.flatMap((course) =>
      course.checks
        .filter((check) => check.type === "choice")
        .map((check) => check.options.indexOf(check.answer)),
    );
    for (const positions of [
      clipPositions,
      scenarioPositions,
      coursePositions,
    ]) {
      expect([...new Set(positions)].sort()).toEqual([0, 1, 2]);
    }
  });

  it("contains six timed stories with matching media and learning references", () => {
    expect(clips.map((clip) => clip.id)).toEqual([
      "coffee",
      "plans",
      "help",
      "greetings",
      "food",
      "directions",
    ]);
    for (const clip of clips) {
      expect(clip.seconds).toBe(18);
      expect(clip.videoSrc).toBe(`/media/${clip.id}.mp4`);
      expect(clip.posterSrc).toBe(`/media/${clip.id}.jpg`);
      expect(clip.scenes.map(({ start, end }) => [start, end])).toEqual([
        [0, 6],
        [6, 12],
        [12, 18],
      ]);
      expect(clip.scenes.every((scene) => scene.en && scene.zh)).toBe(true);
      expect(clip.challenge.options).toContain(clip.challenge.answer);
      expect(new Set(clip.challenge.options).size).toBe(
        clip.challenge.options.length,
      );
      expect(
        experiencePhrases.some((phrase) => phrase.id === clip.phraseId),
      ).toBe(true);
      expect(
        scenarios.some((scenario) => scenario.id === clip.scenarioId),
      ).toBe(true);
      expect(microCourses.some((course) => course.id === clip.courseId)).toBe(
        true,
      );
    }
  });

  it("preserves the exact sentences used in the narrated media", () => {
    expect(clips.map((clip) => clip.scenes.map((scene) => scene.en))).toEqual([
      [
        "Hi! What would you like?",
        "I'd like a coffee, please.",
        "Sure. Here you go.",
      ],
      [
        "Do you have plans for the weekend?",
        "Not yet. How about you?",
        "Let's go for a walk.",
      ],
      [
        "Excuse me. Can you help me?",
        "Of course. What do you need?",
        "I'm looking for the train station.",
      ],
      [
        "Hi! Is this seat taken?",
        "No, please sit down.",
        "Thanks. I'm Alex. Nice to meet you.",
      ],
      [
        "Are you ready to order?",
        "I'd like some noodles, please.",
        "Anything to drink?",
      ],
      [
        "Excuse me. Where is the station?",
        "Go straight and turn left.",
        "Thank you. Have a nice day.",
      ],
    ]);
  });

  it("provides twelve unique reusable expression cards", () => {
    expect(experiencePhrases).toHaveLength(12);
    expect(new Set(experiencePhrases.map((phrase) => phrase.id)).size).toBe(12);
    for (const phrase of experiencePhrases) {
      expect(phrase.id.startsWith("expr-")).toBe(true);
      expect(
        Object.values(phrase).every(
          (value) => typeof value === "string" && value.trim(),
        ),
      ).toBe(true);
    }
  });

  it("gives each scenario four meaningful turns with one correct response", () => {
    expect(scenarios.map((scenario) => scenario.id)).toEqual([
      "cafe",
      "meet",
      "station",
    ]);
    for (const scenario of scenarios) {
      expect(scenario.steps).toHaveLength(4);
      expect(new Set(scenario.steps.map((step) => step.id)).size).toBe(4);
      for (const step of scenario.steps) {
        expect(step.options).toHaveLength(3);
        expect(step.options.filter((option) => option.correct)).toHaveLength(1);
        if (step.acceptedAnswers) {
          const correct = step.options.find((option) => option.correct)!;
          expect(step.acceptedAnswers).toContain(correct.text);
          expect(step.acceptedAnswers.length).toBeGreaterThanOrEqual(2);
        }
        expect(
          step.options.every((option) => option.reply && option.explanation),
        ).toBe(true);
      }
      expect(
        scenario.phraseIds.every((id) =>
          experiencePhrases.some((phrase) => phrase.id === id),
        ),
      ).toBe(true);
    }
  });

  it("connects four short courses to active expression checks", () => {
    expect(microCourses.map((course) => course.id)).toEqual([
      "polite",
      "smalltalk",
      "questions",
      "listening",
    ]);
    for (const course of microCourses) {
      expect(course.slides).toHaveLength(3);
      expect(course.checks).toHaveLength(2);
      expect(course.checks.some((check) => check.type === "build")).toBe(true);
      for (const check of course.checks) {
        expect(check.explanation.trim().length).toBeGreaterThan(12);
        if (check.type === "build")
          expect(check.options.join(" ")).toBe(check.answer);
        else expect(check.options).toContain(check.answer);
      }
      expect(
        course.phraseIds.every((id) =>
          experiencePhrases.some((phrase) => phrase.id === id),
        ),
      ).toBe(true);
    }
  });
});
