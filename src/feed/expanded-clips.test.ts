import { describe, expect, it } from "vitest";
import { expandedClips } from "./expanded-clips";
import { learningUnits } from "../path";

describe("original expanded feed corpus", () => {
  it("connects 78 distinct timed clips to all graded unit words and practice", () => {
    expect(expandedClips).toHaveLength(78);
    expect(new Set(expandedClips.map((clip) => clip.id)).size).toBe(78);
    expect(
      new Set(
        expandedClips.map((clip) =>
          clip.scenes.map((scene) => scene.en).join("|"),
        ),
      ).size,
    ).toBe(78);
    for (const unit of learningUnits)
      for (let n = 1; n <= 3; n++) {
        const clip = expandedClips.find(
          (item) => item.id === `daily-${unit.id}-${n}`,
        )!;
        const target = unit.words[n === 1 ? 4 : n === 2 ? 5 : 0];
        expect(clip).toBeTruthy();
        expect(clip.phraseId).toBe(target.id);
        expect(clip.courseId).toBe(unit.course.id);
        expect(clip.scenarioId).toBe(unit.scenario.id);
        expect(clip.videoSrc).toBe(`/media/${clip.id}.mp4`);
        expect(clip.posterSrc).toBe(`/media/${clip.id}.jpg`);
        expect(clip.seconds).toBe(18);
        expect(clip.level).toBe(
          unit.day <= 7 ? "A0" : unit.day <= 20 ? "A1" : "A2",
        );
        expect(clip.scenes.map((scene) => [scene.start, scene.end])).toEqual([
          [0, 6],
          [6, 12],
          [12, 18],
        ]);
        expect(clip.scenes[1].en).toBe(
          n === 3 ? target.example : target.english,
        );
        expect(clip.scenes[1].zh).toBe(
          n === 3 ? target.translation : target.meaning,
        );
        expect(clip.challenge.answer).toBe(target.english);
        expect(clip.challenge.options).toHaveLength(3);
        expect(new Set(clip.challenge.options).size).toBe(3);
        expect(clip.challenge.options).toContain(clip.challenge.answer);
        expect(clip.challenge.explanation.length).toBeGreaterThan(20);
        for (const scene of clip.scenes) {
          expect(scene.en.trim().split(/\s+/).length).toBeLessThanOrEqual(12);
          expect(scene.zh).toMatch(/[\u4e00-\u9fff]/);
        }
      }
  });
  it("spreads correct answers and covers all feed themes", () => {
    expect(
      [
        ...new Set(
          expandedClips.map((clip) =>
            clip.challenge.options.indexOf(clip.challenge.answer),
          ),
        ),
      ].sort(),
    ).toEqual([0, 1, 2]);
    expect(
      [...new Set(expandedClips.map((clip) => clip.topic))].sort(),
    ).toEqual(["life", "social", "travel"]);
  });
});
