import { Keyboard, Mic, Volume2 } from "lucide-react";
import { useState } from "react";
import SpeakingRecorder from "../components/SpeakingRecorder";
import {
  playConversationAudio,
  stopConversationAudio,
} from "../conversation/audio";
import type { CoachAction, CoachSession, CoachTask } from "./types";
export default function ExpressionResponse({
  session,
  task,
  draft,
  onDraft,
  disabled,
  suspended,
  send,
  notify,
}: {
  session: CoachSession;
  task: CoachTask;
  draft: string;
  onDraft: (value: string) => void;
  disabled: boolean;
  suspended: boolean;
  send: (action: CoachAction) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  const [selfCheck, setSelfCheck] = useState(false);
  const at = { sessionId: session.id };
  return (
    <>
      <div className="practice-input-mode" aria-label="回应方式">
        <button
          disabled={disabled}
          aria-pressed={session.modality === "speak"}
          onClick={() => void send({ ...at, type: "modality", value: "speak" })}
        >
          <Mic size={17} />
          开口练习
        </button>
        <button
          disabled={disabled}
          aria-pressed={session.modality === "write"}
          onClick={() => void send({ ...at, type: "modality", value: "write" })}
        >
          <Keyboard size={17} />
          安静打字
        </button>
      </div>
      {session.hints > 0 && (
        <aside className="expression-example" aria-label="表达提示">
          <p>{task.focus}</p>
          {session.hints === 2 && (
            <>
              <p lang="en">{task.accepted[0]}</p>
              <button
                className="practice-text-button"
                disabled={disabled}
                onClick={() => playConversationAudio(task.accepted[0], notify)}
              >
                <Volume2 size={17} />
                听表达示例
              </button>
              <details>
                <summary>更多说法</summary>
                {task.accepted.slice(1).map((line) => (
                  <p key={line} lang="en">
                    {line}
                  </p>
                ))}
              </details>
            </>
          )}
        </aside>
      )}
      {session.hints < 2 && (
        <button
          className="practice-text-button"
          disabled={disabled}
          onClick={() =>
            void send({
              ...at,
              type: "hint",
              level: session.hints === 0 ? 1 : 2,
            })
          }
        >
          {session.hints === 0 ? "给我一点提示" : "看看表达示例"}
        </button>
      )}
      {session.modality === "write" ? (
        <div className="practice-written">
          <label htmlFor="expression-response">我的英语回应</label>
          <textarea
            id="expression-response"
            lang="en"
            value={draft}
            disabled={suspended}
            spellCheck={false}
            maxLength={500}
            onChange={(e) => onDraft(e.target.value)}
            placeholder="先试着用自己的话说清楚……"
          />
          <p className="practice-note">本轮核对文字表达，不计为开口。</p>
          <button
            className="primary-button practice-wide"
            disabled={disabled || !draft.trim()}
            onClick={() =>
              void send({ ...at, type: "submit", value: draft, input: "typed" })
            }
          >
            提交回应
          </button>
        </div>
      ) : (
        <div>
          <SpeakingRecorder
            prompt={task.prompt}
            filename={`expression-${session.expressionId}-${session.id}`}
            suspended={suspended}
            onBeforeRecord={stopConversationAudio}
            maxSeconds={60}
          />
          <p className="practice-note">
            录音可当场回听或下载；这次录音不会自动加入本机录音库。
          </p>
          {!selfCheck ? (
            <button
              className="primary-button practice-wide"
              disabled={disabled}
              onClick={() => setSelfCheck(true)}
            >
              我说完了，核对意思
            </button>
          ) : (
            <div className="expression-self-check">
              <p>{task.focus}</p>
              <p className="practice-note">
                按自己刚才的表达选择，本轮会标明“自查”。
              </p>
              <button
                className="practice-soft-button"
                disabled={disabled}
                onClick={() =>
                  void send({ ...at, type: "spoken", assessment: "met" })
                }
              >
                我表达清楚了
              </button>
              <button
                className="practice-soft-button"
                disabled={disabled}
                onClick={() =>
                  void send({ ...at, type: "spoken", assessment: "unsure" })
                }
              >
                我还不确定
              </button>
              <button
                className="practice-soft-button"
                disabled={disabled}
                onClick={() =>
                  void send({ ...at, type: "spoken", assessment: "retry" })
                }
              >
                我需要重练
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
