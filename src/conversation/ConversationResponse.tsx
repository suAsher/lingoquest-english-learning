import { Keyboard, Mic, Volume2 } from "lucide-react";
import { useState } from "react";
import SpeakingRecorder from "../components/SpeakingRecorder";
import SpeechDraft from "./SpeechDraft";
import { saveRecording } from "../recordings/storage";
import { playConversationAudio, stopConversationAudio } from "./audio";
import type { ConversationTurn } from "./content-types";
import type { ConversationAction, ConversationSession } from "./types";
export default function ConversationResponse({
  session,
  turn,
  draft,
  onDraft,
  disabled,
  suspended,
  profileId,
  send,
  run,
  onAction,
  notify,
}: {
  session: ConversationSession;
  turn: ConversationTurn;
  draft: string;
  onDraft: (value: string) => void;
  disabled: boolean;
  suspended: boolean;
  profileId: string;
  send: (action: ConversationAction) => Promise<boolean>;
  run: (work: () => Promise<boolean>) => Promise<boolean>;
  onAction: (action: ConversationAction) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  const [selfCheck, setSelfCheck] = useState(false),
    [transcript, setTranscript] = useState<string | null>(null),
    [transcriptionOpen, setTranscriptionOpen] = useState(false);
  const at = { sessionId: session.id, nodeId: session.nodeId };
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
        <aside className="conversation-help">
          <p>{turn.focus}</p>
          {session.hints === 2 && (
            <>
              {turn.choices.map((choice) => (
                <div key={choice.id}>
                  <span>{choice.labelZh}</span>
                  <p lang="en">{choice.accepted[0]}</p>
                  {choice.accepted.length > 1 && (
                    <details className="conversation-alternatives">
                      <summary>更多说法</summary>
                      {choice.accepted.slice(1).map((line) => (
                        <p key={line} lang="en">
                          {line}
                        </p>
                      ))}
                    </details>
                  )}
                  <button
                    className="practice-text-button"
                    disabled={disabled}
                    onClick={() =>
                      playConversationAudio(choice.accepted[0], notify)
                    }
                  >
                    <Volume2 size={16} />
                    听示例：{choice.labelZh}
                  </button>
                </div>
              ))}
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
          <label htmlFor="conversation-response">我的英语回应</label>
          <textarea
            id="conversation-response"
            value={draft}
            maxLength={500}
            lang="en"
            disabled={suspended}
            spellCheck={false}
            placeholder="试着接住对方的话……"
            onChange={(event) => {
              setTranscript(null);
              onDraft(event.target.value);
            }}
          />
          <p className="practice-note">这轮按文字核对，之后仍可开口练。</p>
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
        <div className="conversation-spoken">
          <p className="practice-note">
            先试着说出来，再核对意思。可以录音回听。
          </p>
          {!transcriptionOpen && (
            <SpeakingRecorder
              prompt={turn.intent}
              filename={`conversation-${session.scenarioId}-${session.variant}-${session.id}-${session.nodeId}`}
              maxSeconds={60}
              suspended={suspended}
              onBeforeRecord={stopConversationAudio}
              onSave={async (blob, mime) => {
                if (disabled) return false;
                let recordingId: string | undefined;
                let audioFailed = false;
                let audioError: unknown;
                const linked = await run(async () => {
                  if (!recordingId) {
                    try {
                      const row = await saveRecording(profileId, {
                        taskId: `conversation:${session.scenarioId}:${session.variant}:${session.id}:${session.nodeId}`,
                        title: `${session.kind === "baseline" ? "第一次尝试" : session.kind === "followup" ? "第7天回访" : "连续对话"} · ${turn.intent}`,
                        prompt: turn.partner,
                        blob,
                        mime,
                      });
                      recordingId = row.id;
                    } catch (error) {
                      audioFailed = true;
                      audioError = error;
                      // No progress changed. Finish the queue without locking
                      // the conversation, then let the recorder show the error.
                      return true;
                    }
                  }
                  return onAction({ ...at, type: "recording", recordingId });
                });
                if (audioFailed) throw audioError;
                return linked;
              }}
            />
          )}
          <details
            className="conversation-transcription"
            open={transcriptionOpen}
          >
            <summary
              aria-disabled={disabled}
              onClick={(event) => {
                event.preventDefault();
                if (!disabled) setTranscriptionOpen((value) => !value);
              }}
            >
              改用语音转文字（会结束临时录音）
            </summary>
            {transcriptionOpen && (
              <SpeechDraft
                disabled={disabled}
                onBeforeStart={stopConversationAudio}
                suspended={suspended}
                sessionKey={`${session.id}-${session.nodeId}-${session.modality}`}
                notify={notify}
                onConfirm={(value) => {
                  setTranscript(value);
                  onDraft(value);
                }}
              />
            )}
            {transcript !== null && (
              <>
                <p lang="en">{transcript}</p>
                <button
                  className="practice-soft-button"
                  disabled={disabled || !transcript.trim()}
                  onClick={() =>
                    void send({
                      ...at,
                      type: "submit",
                      value: transcript,
                      input: "transcript",
                    })
                  }
                >
                  核对已确认的转写
                </button>
              </>
            )}
            {draft && transcript === null && (
              <p className="practice-note">
                上次的回应草稿已保留，可切到“安静打字”继续核对。
              </p>
            )}
          </details>
          {!selfCheck ? (
            <button
              className="primary-button practice-wide"
              disabled={disabled}
              onClick={() => setSelfCheck(true)}
            >
              我说完了，核对意思
            </button>
          ) : (
            <div className="conversation-self-check">
              <p>{turn.focus}</p>
              <p className="practice-note">
                你刚才表达了哪一个意思？按真实情况选择，这一轮由你自查。
              </p>
              {turn.choices.map((choice) => (
                <button
                  className="practice-soft-button practice-wide"
                  key={choice.id}
                  disabled={disabled}
                  onClick={() =>
                    void send({
                      ...at,
                      type: "spoken",
                      choiceId: choice.id,
                      assessment: "met",
                    })
                  }
                >
                  {choice.labelZh}
                </button>
              ))}
              <div className="practice-button-row">
                <button
                  className="practice-soft-button"
                  disabled={disabled}
                  onClick={() =>
                    void send({ ...at, type: "spoken", assessment: "retry" })
                  }
                >
                  还没表达清楚
                </button>
                <button
                  className="practice-soft-button"
                  disabled={disabled}
                  onClick={() =>
                    void send({ ...at, type: "spoken", assessment: "unsure" })
                  }
                >
                  暂不确定
                </button>
              </div>
            </div>
          )}
          <p className="practice-note">
            录音和转写不自动评价发音，口述结果按你的自查记录。
          </p>
        </div>
      )}
    </>
  );
}
