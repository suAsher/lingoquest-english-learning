import type { ShortClip } from "../experience/types";
import { learningUnits } from "../path";
import { weekOneClipGroups } from "./content/week-one";
import { weekTwoClipGroups } from "./content/week-two";
import { stageTwoClipGroups } from "./content/stage-two";
import { stageThreeClipGroups } from "./content/stage-three";

const colors = { life: "#3F5140", social: "#55465C", travel: "#34575E" };
/** Stable original scripts paired with existing learning cards; no runtime media generation. */
export const expandedClips: ShortClip[] = [
  ...weekOneClipGroups,
  ...weekTwoClipGroups,
  ...stageTwoClipGroups,
  ...stageThreeClipGroups,
].flatMap((group) => {
  const unit = learningUnits.find((item) => item.id === group.unitId);
  if (!unit) throw new Error(`Missing learning unit ${group.unitId}`);
  return group.clips.map((seed, index): ShortClip => {
    const target = unit.words[index === 0 ? 4 : index === 1 ? 5 : 0];
    const id = `daily-${unit.id}-${index + 1}`;
    const answer = target.english;
    const position = (unit.day + index) % 3;
    const options = [...seed.wrong];
    options.splice(position, 0, answer);
    return {
      id,
      title: seed.title,
      subtitle: `${unit.theme} · ${index === 2 ? "听懂一个关键词" : "在生活里用上一句"}`,
      topic: group.topic,
      level: unit.day <= 7 ? "A0" : unit.day <= 20 ? "A1" : "A2",
      seconds: 18,
      color: colors[group.topic],
      emoji: unit.course.emoji,
      videoSrc: `/media/${id}.mp4`,
      posterSrc: `/media/${id}.jpg`,
      phraseId: target.id,
      scenarioId: unit.scenario.id,
      courseId: unit.course.id,
      scenes: [
        { start: 0, end: 6, en: seed.first[0], zh: seed.first[1] },
        {
          start: 6,
          end: 12,
          en: index === 2 ? target.example : target.english,
          zh: index === 2 ? target.translation : target.meaning,
        },
        { start: 12, end: 18, en: seed.last[0], zh: seed.last[1] },
      ],
      challenge: {
        prompt:
          index === 2
            ? `视频里，哪个词表示“${target.meaning}”？`
            : `想表达“${target.meaning}”，哪一句最合适？`,
        options,
        answer,
        explanation: seed.explanation,
      },
    };
  });
});
