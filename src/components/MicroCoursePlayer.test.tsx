import { afterEach, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import MicroCoursePlayer from "./MicroCoursePlayer";
import { createInitialProgress } from "../learning/engine";
import type { MicroCourse, ExperienceState } from "../experience/types";
import { microCourses } from "../experience/content";
import {
  restartActivity,
  setCourseSlide,
  submitActivityAnswer,
} from "../learning/experience";
import type { Progress } from "../learning/types";

const course: MicroCourse = {
  id: "practice-polite",
  title: "把需求说得更礼貌",
  subtitle: "一个句型，很多生活场景",
  emoji: "☕",
  minutes: 3,
  phraseIds: [],
  slides: [
    {
      title: "先认识这个表达",
      body: "用 I would like 来表达想要。",
      en: "I would like some water.",
      zh: "我想要一些水。",
      tip: "加上 please 会更礼貌。",
    },
    {
      title: "换一样你想要的东西",
      body: "把 water 换成 coffee。",
      en: "I would like a coffee.",
      zh: "我想要一杯咖啡。",
      tip: "现在换一个场景试试。",
    },
  ],
  checks: [
    {
      id: "practice-check",
      type: "build",
      prompt: "拼出一句礼貌的请求",
      english: "Water, please.",
      translation: "请给我水。",
      options: ["Water,", "please."],
      answer: "Water, please.",
      explanation: "在需求后加 please，表达就更礼貌。",
    },
  ],
};
const emptyExperience = (): ExperienceState => ({
  savedPhraseIds: [],
  completedActivities: [],
  activityLog: {},
  sessions: {},
  lastClipId: null,
  watchedClipIds: [],
});

function RealCourseHarness() {
  const [progress, setProgress] = useState<Progress>(createInitialProgress);
  return (
    <>
      <output aria-label="实际经验">{progress.xp}</output>
      <MicroCoursePlayer
        course={microCourses[0]}
        progress={progress}
        onClose={() => {}}
        notify={() => {}}
        onAnswer={async (id, answer) => {
          const result = submitActivityAnswer(progress, id, answer);
          setProgress(result.progress);
          return result;
        }}
        onRestart={async (id) => {
          setProgress(restartActivity(progress, id));
          return true;
        }}
        onSlide={async (id, slide) => {
          setProgress(setCourseSlide(progress, id, slide));
          return true;
        }}
      />
    </>
  );
}

it("real course joins reading, comprehension and active sentence production before awarding", async () => {
  render(<RealCourseHarness />);
  for (let index = 0; index < microCourses[0].slides.length; index++) {
    const label =
      index === microCourses[0].slides.length - 1 ? "开始小练习" : "继续学一点";
    fireEvent.click(screen.getByRole("button", { name: label }));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "正在记录…" })).toBeNull(),
    );
  }
  expect(screen.getByLabelText("实际经验").textContent).toBe("0");
  fireEvent.click(
    screen.getByRole("button", {
      name: new RegExp(
        microCourses[0].checks[0].answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      ),
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "检查答案" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "继续练习" })).toBeTruthy(),
  );
  expect(
    screen.getByRole("heading", { name: microCourses[0].checks[0].prompt }),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "继续练习" }));
  for (const word of microCourses[0].checks[1].options)
    fireEvent.click(screen.getByRole("button", { name: word }));
  fireEvent.click(screen.getByRole("button", { name: "检查答案" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "这个表达，现在会用了。" }),
    ).toBeTruthy(),
  );
  expect(screen.getByLabelText("实际经验").textContent).toBe("15");
});
function Harness({ slide = 0 }: { slide?: number }) {
  const [progress, setProgress] = useState(() => ({
    ...createInitialProgress(),
    experience: {
      ...emptyExperience(),
      sessions: {
        "course:practice-polite": {
          index: 0,
          answers: [] as string[],
          mistakes: 0,
          slide,
        },
      },
    },
  }));
  return (
    <MicroCoursePlayer
      course={course}
      progress={progress}
      onClose={() => {}}
      notify={() => {}}
      onRestart={async () => true}
      onSlide={async (_id, next) => {
        setProgress((p) => ({
          ...p,
          experience: {
            ...p.experience,
            sessions: {
              "course:practice-polite": {
                ...p.experience.sessions["course:practice-polite"],
                slide: next,
              },
            },
          },
        }));
        return true;
      }}
      onAnswer={async (_id, answer) => {
        const correct = answer === course.checks[0].answer;
        if (correct)
          setProgress((p) => ({
            ...p,
            experience: {
              ...p.experience,
              sessions: {
                "course:practice-polite": {
                  ...p.experience.sessions["course:practice-polite"],
                  index: 1,
                  answers: [answer],
                },
              },
            },
          }));
        return {
          correct,
          complete: correct,
          awardedXP: correct ? 15 : 0,
          feedback: course.checks[0].explanation,
        };
      }}
    />
  );
}
afterEach(cleanup);
describe("microcourse experience", () => {
  it("resumes reading and reaches an active word-building practice", async () => {
    render(<Harness slide={1} />);
    expect(
      screen.getByRole("heading", { name: "换一样你想要的东西" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "开始小练习" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "拼出一句礼貌的请求" }),
      ).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Water," }));
    fireEvent.click(screen.getByRole("button", { name: "please." }));
    fireEvent.click(screen.getByRole("button", { name: "检查答案" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "这个表达，现在会用了。" }),
      ).toBeTruthy(),
    );
    expect(screen.getByText("+15 XP", { exact: true })).toBeTruthy();
  });

  it("persists the next reading step before showing it", async () => {
    render(<Harness />);
    expect(
      screen.getByRole("heading", { name: "先认识这个表达" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "继续学一点" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "换一样你想要的东西" }),
      ).toBeTruthy(),
    );
  });
});
