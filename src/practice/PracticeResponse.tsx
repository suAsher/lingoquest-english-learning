import { Mic, Keyboard, Volume2, Lightbulb } from "lucide-react";
import SpeakingRecorder from "../components/SpeakingRecorder";
import { playPracticeAudio, stopPracticeAudio } from "./audio";
import { saveRecording } from "../recordings/storage";
import type { PracticeAction, PracticeSession, PracticeStep } from "./types";

export default function PracticeResponse({
  session,
  step,
  draft,
  profileId,
  disabled,
  suspended,
  notify,
  send,
  onDraft,
  expressionTip,
}: {
  session: PracticeSession;
  step: PracticeStep;
  draft: string;
  profileId: string;
  disabled: boolean;
  suspended: boolean;
  notify: (message: string) => void;
  send: (action: PracticeAction) => Promise<boolean>;
  onDraft: (value: string) => void;
  expressionTip?: string;
}) {
  const turn = step.turn!;
  const at = { sessionId: session.id, stepId: step.id };
  return (
    <div className="practice-response">
      <div className="practice-intent">
        <span>
          {step.kind === "transfer"
            ? "换个情境，再用一次"
            : step.kind === "guided"
              ? "先借助示范，试着回应"
              : "这次，你来接话"}
        </span>
        <h2>{turn.situation}</h2>
        <p>{turn.intent}</p>
      </div>
      <div className="practice-partner">
        <span>对方说</span>
        <p lang="en">{turn.partner}</p>
        <button
          className="practice-text-button"
          disabled={disabled}
          onClick={() => playPracticeAudio(turn.partner, notify)}
        >
          <Volume2 size={18} />
          听对方说
        </button>
      </div>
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
      {session.hintLevel > 0 && (
        <div className="practice-help">
          <Lightbulb size={18} />
          <div>
            <p>{turn.focus}</p>
            {session.hintLevel === 2 && (
              <>
                <p className="practice-note">
                  可以这样说，也可以用自己的表达。
                </p>
                {turn.accepted.map((line) => (
                  <p key={line} lang="en">
                    {line}
                  </p>
                ))}
                {expressionTip && (
                  <p className="practice-note">{expressionTip}</p>
                )}
                <button
                  className="practice-text-button"
                  disabled={disabled}
                  onClick={() => playPracticeAudio(turn.accepted[0], notify)}
                >
                  <Volume2 size={16} />
                  听示例
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {session.hintLevel < 2 && (
        <button
          className="practice-text-button"
          disabled={disabled}
          onClick={() =>
            void send({
              ...at,
              type: "hint",
              level: session.hintLevel === 0 ? 1 : 2,
            })
          }
        >
          {session.hintLevel === 0 ? "给我一点提示" : "看看表达示例"}
        </button>
      )}
      {session.modality === "write" ? (
        <div className="practice-written">
          <label htmlFor="practice-response">我的英语回应</label>
          <textarea
            id="practice-response"
            lang="en"
            maxLength={500}
            value={draft}
            disabled={suspended}
            autoCapitalize="sentences"
            spellCheck={false}
            placeholder="先试着用自己的话表达……"
            onChange={(event) => onDraft(event.target.value)}
          />
          <p className="practice-note">本轮记为文字表达，之后仍可开口练。</p>
          <button
            className="primary-button practice-wide"
            disabled={disabled || !draft.trim()}
            onClick={() => void send({ ...at, type: "submit", value: draft })}
          >
            提交回应
          </button>
        </div>
      ) : (
        <div className="practice-spoken">
          <p className="practice-note">
            先自己说出来。可以录音回听，也可以直接开口后自查。
          </p>
          <SpeakingRecorder
            onBeforeRecord={stopPracticeAudio}
            prompt={turn.intent}
            filename={`${session.unitId}-${step.id}`}
            maxSeconds={45}
            suspended={suspended}
            onSave={async (blob, mime) => {
              await saveRecording(profileId, {
                taskId: step.id,
                title: turn.situation,
                prompt: turn.partner,
                blob,
                mime,
              });
              return true;
            }}
          />
          <div className="practice-self-check">
            <p>{turn.focus}</p>
            <p className="practice-note">本轮由你自查，未自动评价发音。</p>
            <button
              className="primary-button practice-wide"
              disabled={disabled}
              onClick={() =>
                void send({ ...at, type: "submit", assessment: "met" })
              }
            >
              我说清楚了
            </button>
            <div className="practice-button-row">
              <button
                className="practice-soft-button"
                disabled={disabled}
                onClick={() =>
                  void send({ ...at, type: "submit", assessment: "retry" })
                }
              >
                还需要练
              </button>
              <button
                className="practice-soft-button"
                disabled={disabled}
                onClick={() =>
                  void send({ ...at, type: "submit", assessment: "unsure" })
                }
              >
                暂不确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
