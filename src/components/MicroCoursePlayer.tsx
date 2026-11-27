import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  Volume2,
} from "lucide-react";
import type { Progress } from "../learning/types";
import type {
  ActivityFeedback,
  ActivityId,
  MicroCourse,
} from "../experience/types";
import { Dialog, speak } from "./ui";
import ActivityQuestion, {
  ActivityOutcome,
  ActivityRecovery,
  useActivityAudio,
} from "./ActivityQuestion";

export interface MicroCoursePlayerProps {
  course: MicroCourse;
  progress: Progress;
  onClose: () => void;
  onAnswer: (
    activityId: ActivityId,
    answer: string,
  ) => Promise<ActivityFeedback | null>;
  onRestart: (activityId: ActivityId) => Promise<boolean>;
  onSlide: (courseId: string, index: number) => Promise<boolean>;
  notify: (message: string) => void;
}

export default function MicroCoursePlayer({
  course,
  progress,
  onClose,
  onAnswer,
  onRestart,
  onSlide,
  notify,
}: MicroCoursePlayerProps) {
  const activityId: ActivityId = `course:${course.id}`;
  const session = progress.experience.sessions[activityId];
  const incoming = session?.index ?? 0;
  const [index, setIndex] = useState(Math.min(incoming, course.checks.length));
  const [slide, setSlide] = useState(
    incoming > 0
      ? course.slides.length
      : Math.min(session?.slide ?? 0, course.slides.length),
  );
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<ActivityFeedback | null>(null);
  const [outcome, setOutcome] = useState<number | null>(
    incoming >= course.checks.length ? 0 : null,
  );
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [issue, setIssue] = useState("");
  useActivityAudio();
  useEffect(() => {
    if (busy) return;
    const expected =
      outcome !== null
        ? course.checks.length
        : index + (feedback?.correct ? 1 : 0);
    if (incoming !== expected) setRecovery(true);
  }, [incoming, index, feedback, outcome, busy, course.checks.length]);
  const sync = () => {
    setIndex(Math.min(incoming, course.checks.length));
    setSlide(
      incoming > 0
        ? course.slides.length
        : Math.min(session?.slide ?? 0, course.slides.length),
    );
    setAnswer("");
    setFeedback(null);
    setRecovery(false);
    setIssue("");
    setOutcome(incoming >= course.checks.length ? 0 : null);
  };
  const moveSlide = async (next: number) => {
    if (busy) return;
    setBusy(true);
    try {
      if (await onSlide(course.id, next)) {
        setSlide(next);
        window.speechSynthesis?.cancel();
      } else setRecovery(true);
    } catch {
      notify("暂时没能保存阅读位置，请再试一次。");
    } finally {
      setBusy(false);
    }
  };
  const check = async () => {
    if (!answer.trim() || busy || feedback) return;
    setBusy(true);
    try {
      const result = await onAnswer(activityId, answer.trim());
      if (!result) {
        setIssue("这次练习还没有记录，答案已保留，请再试一次。");
        return;
      }
      setIssue("");
      setFeedback(result);
      if (result.complete) setOutcome(result.awardedXP);
    } catch {
      notify("暂时没能记录练习，请再试一次。");
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    if (feedback?.correct) setIndex(incoming);
    setAnswer("");
    setFeedback(null);
  };
  const restart = async () => {
    setBusy(true);
    try {
      if (await onRestart(activityId)) {
        setIndex(0);
        setSlide(0);
        setAnswer("");
        setFeedback(null);
        setOutcome(null);
        setRecovery(false);
        setIssue("");
      } else setRecovery(true);
    } catch {
      notify("暂时无法重新开始，请稍后再试。");
    } finally {
      setBusy(false);
    }
  };
  const reading = course.slides[slide];
  const exercise = course.checks[index];
  const inClass = slide < course.slides.length;
  const body =
    recovery || (!inClass && !exercise && outcome === null) ? (
      <ActivityRecovery onSync={sync} />
    ) : outcome !== null ? (
      <ActivityOutcome
        title="这个表达，现在会用了。"
        message={`你完成了「${course.title}」的小练习。换一个生活场景，试着再用一次。`}
        emoji={course.emoji}
        awardedXP={outcome}
        phraseCount={course.phraseIds.length}
        onClose={onClose}
        onRestart={restart}
        busy={busy}
      />
    ) : (
      <>
        <div className="activity-dialog-header">
          <span>
            <BookOpen size={15} />
            轻课堂 · 约 {course.minutes} 分钟
          </span>
          <span>
            {inClass
              ? `讲解 ${slide + 1} / ${course.slides.length}`
              : `练习 ${index + 1} / ${course.checks.length}`}
          </span>
        </div>
        <div className="activity-progress">
          <i
            style={{
              width: `${((slide + index) / (course.slides.length + course.checks.length)) * 100}%`,
            }}
          />
        </div>
        {inClass ? (
          <section className="microcourse-reading">
            <div className="microcourse-identity">
              <span aria-hidden="true">{course.emoji}</span>
              <div>
                <span className="activity-kicker">ONE USEFUL EXPRESSION</span>
                <h3>{course.title}</h3>
              </div>
            </div>
            <div className="microcourse-step">
              {String(slide + 1).padStart(2, "0")}
            </div>
            <h2>{reading.title}</h2>
            <p className="microcourse-body">{reading.body}</p>
            <div className="microcourse-example">
              <button
                className="icon-button"
                aria-label="朗读例句"
                onClick={() => speak(reading.en, notify)}
              >
                <Volume2 size={22} />
              </button>
              <p lang="en">{reading.en}</p>
              <span>{reading.zh}</span>
            </div>
            <div className="microcourse-tip">
              <Lightbulb size={20} />
              <p>{reading.tip}</p>
            </div>
            <div
              className="microcourse-dots"
              aria-label={`讲解第 ${slide + 1} 页，共 ${course.slides.length} 页`}
            >
              {course.slides.map((_, number) => (
                <i key={number} className={number === slide ? "active" : ""} />
              ))}
            </div>
          </section>
        ) : (
          <section className="microcourse-practice">
            <ActivityQuestion
              key={exercise.id}
              exercise={exercise}
              answer={answer}
              onChange={setAnswer}
              disabled={busy || Boolean(feedback)}
              notify={notify}
            />
          </section>
        )}
        {feedback && (
          <div
            className={`activity-feedback ${feedback.correct ? "positive" : "try-again"}`}
            role="status"
          >
            <CheckCircle2 size={21} />
            <div>
              <strong>
                {feedback.correct
                  ? "会理解，也开始会表达了。"
                  : "这一步还不熟，再试一次就好。"}
              </strong>
              <p>{feedback.feedback}</p>
            </div>
          </div>
        )}
        {issue && (
          <p className="activity-save-issue" role="alert">
            {issue}
          </p>
        )}
        <div className="activity-dialog-footer">
          <button
            className="text-button"
            disabled={busy || (inClass && slide === 0)}
            onClick={() => void moveSlide(inClass ? slide - 1 : 0)}
          >
            <ArrowLeft size={15} />
            {inClass ? "上一小节" : "回看讲解"}
          </button>
          <button
            className="primary-button"
            disabled={busy || (!inClass && !feedback && !answer.trim())}
            onClick={() => {
              if (inClass) void moveSlide(slide + 1);
              else if (feedback) next();
              else void check();
            }}
          >
            {busy
              ? "正在记录…"
              : inClass
                ? slide === course.slides.length - 1
                  ? "开始小练习"
                  : "继续学一点"
                : feedback
                  ? feedback.correct
                    ? "继续练习"
                    : "再试一次"
                  : "检查答案"}
            <ArrowRight size={16} />
          </button>
        </div>
      </>
    );
  return (
    <Dialog title={`${course.title} · 轻课堂`} onClose={onClose} wide>
      {body}
    </Dialog>
  );
}
