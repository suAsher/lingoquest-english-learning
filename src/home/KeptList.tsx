import { useState } from "react";
import { localDate } from "../learning/activity-dates";
import {
  allowKeeping,
  KEPT_UNREADABLE,
  keptTitle,
  removeKept,
  type KeptAnswers,
} from "../study/kept";
import { changeKept, clearKept, readKept } from "../study/kept-store";

function read(profile: string): KeptAnswers | null {
  try {
    return readKept(profile);
  } catch {
    return null;
  }
}

/** Answers the learner chose to keep on this device, apart from the reference wording. */
export default function KeptList({
  profile,
  back,
}: {
  profile: string;
  back: () => void;
}) {
  const [state, setState] = useState(() => read(profile));
  const [error, setError] = useState("");
  const change = (edit: (latest: KeptAnswers) => KeptAnswers) => {
    try {
      setState(changeKept(profile, edit));
      setError("");
    } catch (cause) {
      setError((cause as Error).message);
    }
  };
  return (
    <div className="lq-page growth-page">
      <button type="button" className="lq-back" onClick={back}>
        ← 我的成长
      </button>
      <header className="lq-heading">
        <h1>我保留的回答</h1>
        {state && <p>共 {state.items.length} 条</p>}
      </header>
      <p className="lq-note">
        只存在这台设备，不会上传，也不在学习备份里。清除浏览器数据或换设备后无法恢复。退出登录后仍留在本机，登录同一账号还能看到。
      </p>
      {error && <p role="alert">{error}</p>}
      {!state && (
        <section className="lq-card">
          <p role="alert">{KEPT_UNREADABLE}</p>
          <div className="lq-actions">
            <button
              type="button"
              className="lq-secondary"
              onClick={() => {
                if (!window.confirm("清空这台设备上保留的回答？无法恢复。"))
                  return;
                clearKept(profile);
                setState(read(profile));
              }}
            >
              清空并重新开始
            </button>
          </div>
        </section>
      )}
      {state && (
        <>
          {!state.items.length && (
            <p className="lq-card">
              还没有保留过。做完情景练习或句型练习后，点「保留这次回答」就会出现在这里。
            </p>
          )}
          {state.items.map((item) => (
            <article key={item.at} className="lq-card kept-answer">
              <small>
                {localDate(new Date(item.at))} · {keptTitle(item.title)}
              </small>
              <p>{item.prompt}</p>
              <small>我的回答</small>
              <strong lang="en">{item.answer}</strong>
              <small>参考说法</small>
              <p lang="en">{item.sample}</p>
              <button
                type="button"
                className="text-button"
                aria-label={`删除：${item.answer}`}
                onClick={() => {
                  if (window.confirm("删除这条回答？删除后无法恢复。"))
                    change((latest) => removeKept(latest, item.at));
                }}
              >
                删除
              </button>
            </article>
          ))}
          <label className="kept-switch">
            <input
              type="checkbox"
              checked={state.mode === "off"}
              onChange={(event) => {
                const on = !event.target.checked;
                change((latest) => allowKeeping(latest, on));
              }}
            />
            不再询问，也不保存。已保留的不受影响，仍可删除。
          </label>
        </>
      )}
    </div>
  );
}
