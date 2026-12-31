import { useState } from "react";
import { ReportLink } from "../account/report-problem";
import { localDate } from "../learning/activity-dates";
import type { Progress } from "../learning/types";
import {
  answerChallenge,
  applyChallenge,
  challengeKept,
  challengePair,
  challengeRecords,
  CHALLENGE_GOAL,
  CHALLENGE_HINT,
  CHALLENGE_HINT_NOTICE,
  nextChallenge,
  type ChallengeEvent,
  type ChallengeRecord,
  type ChallengeTask,
} from "../study/challenge";
import { INVITE_CONDITIONS, type InviteCheck } from "../study/invite-check";
import KeepAnswer from "../study/KeepAnswer";
import { readKept } from "../study/kept-store";
import type { SaveStudy } from "./Starter";

/** Unsent text stays in memory while the app is open. It is never written to storage. */
const drafts = new Map<string, string>();
const monthDay = (day: string) =>
  `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;

/** What the learner chose to keep on this device for a task, if it is still there. */
function keptText(profile: string, item: ChallengeTask): string {
  try {
    return (
      readKept(profile).items.find(({ prompt }) => prompt === item.prompt)
        ?.answer ?? ""
    );
  } catch {
    return "";
  }
}

/** The same goal with another person and day. The first answer to each task is kept. */
export default function ChallengePage({
  progress,
  profileId,
  update,
  back,
  results = false,
}: {
  progress: Progress;
  profileId: string;
  update: SaveStudy;
  back: () => void;
  /** Opened to look at what was done. */
  results?: boolean;
}) {
  const state = progress.challenge;
  const next = nextChallenge(state);
  const ready = next && (!next.opens || next.opens <= localDate());
  const [task, setTask] = useState<ChallengeTask | null>(
    ready && !results ? next.task : null,
  );
  const [result, setResult] = useState<(InviteCheck & { text: string }) | null>(
    null,
  );
  /** Practising a task whose first answer is already on record. */
  const [again, setAgain] = useState(false);
  const [asking, setAsking] = useState(false);
  const [practiceHint, setPracticeHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = `${profileId}:${task?.id}`;
  const [answer, setAnswer] = useState(drafts.get(key) ?? "");
  const hint = again
    ? practiceHint
    : Boolean(task && state?.items[task.id]?.hint);

  const open = (item: ChallengeTask | null, practice: boolean) => {
    setTask(item);
    setAgain(practice);
    setResult(null);
    setAsking(false);
    setPracticeHint(false);
    setError("");
    setAnswer((item && drafts.get(`${profileId}:${item.id}`)) || "");
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  const save = async (event: ChallengeEvent) => {
    if (busy) return false;
    const now = new Date().toISOString();
    setBusy(true);
    setError("");
    try {
      if (
        await update((latest) => ({
          ...latest,
          challenge: applyChallenge(latest.challenge, event, now),
        }))
      )
        return true;
    } catch {
      // Reported below. The text stays in the box.
    } finally {
      setBusy(false);
    }
    setError("没有保存成功，内容还在，请再试一次。");
    return false;
  };
  const showHint = async () => {
    if (again) return setPracticeHint(true);
    if (!asking) return setAsking(true);
    if (task && (await save({ type: "hint", id: task.id }))) setAsking(false);
  };
  const submit = async () => {
    const text = answer.trim();
    if (!task || result || !/[A-Za-z]/.test(text)) return;
    const { check, event } = answerChallenge(task, text);
    if (!(await save(event))) return;
    drafts.delete(key);
    setResult({ ...check, text });
  };

  const records = challengeRecords(state);
  const pair = challengePair(state);
  const side = (record: ChallengeRecord, name: string) => {
    const own = keptText(profileId, record.task);
    return (
      <div className="challenge-side" key={record.task.id}>
        <small>
          {name} · {monthDay(record.day)}
        </small>
        <p>{record.task.prompt}</p>
        <strong>{record.text}</strong>
        {own && (
          <p lang="en" className="challenge-own">
            {own}
          </p>
        )}
      </div>
    );
  };
  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={back}>
        ← 我的成长
      </button>
      <header className="lq-heading">
        <h1>{CHALLENGE_GOAL}</h1>
        <p>同一件事，换个人、换个时间，看看还能不能自己说出来。</p>
      </header>

      {task && !result && (
        <section className="lq-card challenge-task" aria-label="题目">
          <small>
            {again
              ? "再练一次 · 不改变第一次的结果"
              : records.length
                ? "新的一题"
                : "第一题"}
          </small>
          <h2>{task.prompt}</h2>
          <textarea
            aria-label="我的消息"
            lang="en"
            rows={3}
            maxLength={400}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="用英文写下这条消息"
            value={answer}
            onChange={(event) => {
              setAnswer(event.target.value);
              drafts.set(key, event.target.value);
            }}
          />
          {hint && <p className="challenge-hint">{CHALLENGE_HINT}</p>}
          {asking && !hint && (
            <p role="status" className="lq-note">
              {CHALLENGE_HINT_NOTICE}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="lq-actions">
            <button
              type="button"
              className="lq-primary"
              disabled={busy || !/[A-Za-z]/.test(answer)}
              onClick={() => void submit()}
            >
              提交
            </button>
            {!hint && (
              <button
                type="button"
                className="lq-secondary"
                disabled={busy}
                onClick={() => void showHint()}
              >
                {asking ? "仍然看提示" : "给我提示"}
              </button>
            )}
          </div>
          <p className="lq-note">
            {!again && "第一次提交的结果会保留下来，用来和以后对照。"}
            只核对文字，不录音。
          </p>
        </section>
      )}

      {task && result && (
        <section className="lq-card challenge-task" aria-label="结果">
          <small>
            {result.verdict === "pass"
              ? "说对了"
              : result.verdict === "unsure"
                ? "已提交 · 意思待确认"
                : "还差一点"}
          </small>
          <strong lang="en" className="challenge-own">
            {result.text}
          </strong>
          <p role="status">{result.message}</p>
          <ul className="challenge-checks" aria-label="这条消息要说清的事">
            {INVITE_CONDITIONS.map(({ id, label }) => {
              const ok =
                result.verdict === "pass" || result.right?.includes(id);
              const miss = result.miss.includes(id);
              return (
                <li
                  key={id}
                  className={ok ? "is-ok" : miss ? "is-miss" : undefined}
                >
                  {ok && "✓ "}
                  {miss && "要改："}
                  {label}
                </li>
              );
            })}
          </ul>
          <small>一种说法</small>
          <p lang="en">{task.sample}</p>
          <KeepAnswer
            key={result.text}
            profile={profileId}
            entry={challengeKept(
              task,
              result.text,
              progress.challenge?.items[task.id],
            )}
          />
          <div className="lq-actions">
            {result.verdict !== "pass" && (
              <button
                type="button"
                className="lq-primary"
                onClick={() => {
                  setAnswer(result.text);
                  setAgain(true);
                  setPracticeHint(false);
                  setResult(null);
                }}
              >
                改一改再提交
              </button>
            )}
            <button
              type="button"
              className={
                result.verdict === "pass" ? "lq-primary" : "lq-secondary"
              }
              onClick={() => open(null, false)}
            >
              完成
            </button>
          </div>
          <ReportLink where={`换个情境试试 · ${task.prompt}`} />
        </section>
      )}

      {!task && (
        <section className="lq-card" aria-label="下一题">
          {!next ? (
            <p>四道题都做过了。先复习，等新的任务。</p>
          ) : ready ? (
            <div className="lq-actions">
              <button
                type="button"
                className="lq-primary"
                onClick={() => open(next.task, false)}
              >
                做下一题
              </button>
            </div>
          ) : (
            <p>下一题 {monthDay(next.opens!)}开放，会换一个人和时间。</p>
          )}
        </section>
      )}

      {pair && (!task || result) && (
        <section className="lq-card" aria-label="两次对照">
          <small>最近两次 · 相隔 {pair.days} 天</small>
          <h2>{pair.headline}</h2>
          {side(pair.before, "上次")}
          {side(pair.now, "这次")}
        </section>
      )}

      {records.length > 0 && (!task || result) && (
        <>
          <h2 className="home-section-title">做过的题</h2>
          <ul className="lq-card growth-rows">
            {records.map((record) => {
              const text = (
                <span>
                  <strong>{record.task.prompt}</strong>
                  <small>
                    {monthDay(record.day)} · {record.text}
                  </small>
                </span>
              );
              return (
                <li key={record.task.id}>
                  {task ? (
                    text
                  ) : (
                    <button
                      type="button"
                      onClick={() => open(record.task, true)}
                    >
                      {text}
                      <b>
                        {record.entry.first.verdict !== "pass" &&
                        !record.corrected
                          ? "去订正"
                          : "再练"}
                      </b>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {records.length === 1 && (
            <p className="lq-note">再做一道新题，就能看到两次的对照。</p>
          )}
        </>
      )}
    </div>
  );
}
