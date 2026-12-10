import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, Send, Volume2 } from "lucide-react";
import SpeechDraft from "../conversation/SpeechDraft";
import { speak } from "../components/ui";
import { MAX_TURN_CHARS, MAX_USER_TURNS, userTurnCount } from "./model";
import { findScenario } from "./scenarios";
import type { RoleplayApi } from "./api";
import type { RoleplaySession, RoleplaySource } from "./types";

const sourceLabel: Record<RoleplaySource, string> = {
  typed: "打字",
  transcript: "语音转文字",
  edited: "转写后修改",
};

interface Pending {
  requestId: string;
  revision: number;
  text: string;
  source: RoleplaySource;
}

/** Live role-play. The draft and its request ID survive failures so retries never double-send. */
export default function RoleplayConversation({
  api,
  session,
  onChange,
  onFinished,
  notify,
  suspended = false,
}: {
  api: RoleplayApi;
  session: RoleplaySession;
  onChange: (session: RoleplaySession) => void;
  onFinished: (session: RoleplaySession) => void;
  notify: (message: string) => void;
  suspended?: boolean;
}) {
  const scenario = findScenario(session.scenarioId)!;
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState<RoleplaySource>("typed");
  const [busy, setBusy] = useState<"turn" | "finish" | null>(null);
  const [error, setError] = useState("");
  const pending = useRef<Pending | null>(null);
  const finishRequest = useRef<{ id: string; revision: number } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const transcript = useRef<HTMLOListElement | null>(null);
  const turns = userTurnCount(session.turns);
  const atLimit = turns >= MAX_USER_TURNS;

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    transcript.current?.lastElementChild?.scrollIntoView?.({
      block: "nearest",
    });
  }, [session.turns.length]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    const previous = pending.current;
    const request =
      previous &&
      previous.text === text &&
      previous.source === source &&
      previous.revision === session.revision
        ? previous
        : {
            requestId: crypto.randomUUID(),
            revision: session.revision,
            text,
            source,
          };
    pending.current = request;
    setBusy("turn");
    setError("");
    controller.current = new AbortController();
    try {
      const next = await api.turn(
        session.id,
        {
          requestId: request.requestId,
          expectedRevision: request.revision,
          text: request.text,
          source: request.source,
        },
        controller.current.signal,
      );
      pending.current = null;
      setDraft("");
      setSource("typed");
      onChange(next);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError")
        return;
      setError(
        reason instanceof Error ? reason.message : "发送失败，输入已保留。",
      );
    } finally {
      setBusy(null);
    }
  };

  const finish = async () => {
    if (busy || turns < 1 || draft.trim()) return;
    const request =
      finishRequest.current?.revision === session.revision
        ? finishRequest.current
        : { id: crypto.randomUUID(), revision: session.revision };
    finishRequest.current = request;
    setBusy("finish");
    setError("");
    try {
      onFinished(
        await api.finish(session.id, {
          requestId: request.id,
          expectedRevision: request.revision,
        }),
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "暂时无法生成建议，请重试。",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="roleplay-live">
      <header className="roleplay-brief">
        <span className="eyebrow">AI 口语对话</span>
        <h1>{scenario.titleZh}</h1>
        <p>
          对方：<strong>{scenario.partner.name}</strong>，
          {scenario.partner.roleEn}
        </p>
        <p>{scenario.goalZh}</p>
        <ul className="roleplay-objectives" aria-label="沟通任务">
          {scenario.objectives.map((objective) => {
            const met = session.objectives[objective.id] === "likely_met";
            return (
              <li key={objective.id} className={met ? "is-met" : undefined}>
                {met ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <Circle size={16} aria-hidden="true" />
                )}
                <span>{objective.zh}</span>
                {met && <small>AI 判断似乎已完成</small>}
              </li>
            );
          })}
        </ul>
      </header>

      <ol className="roleplay-transcript" ref={transcript} aria-live="polite">
        {session.turns.map((turn) => (
          <li key={turn.id} className={`roleplay-turn is-${turn.role}`}>
            <span className="roleplay-speaker">
              {turn.role === "partner" ? scenario.partner.name : "我"}
              {turn.role === "partner" && (
                <span className="roleplay-ai-tag">AI 生成</span>
              )}
            </span>
            <p lang="en">{turn.text}</p>
            {turn.role === "partner" ? (
              <button
                type="button"
                aria-label="朗读这句"
                onClick={() => speak(turn.text, notify)}
              >
                <Volume2 size={15} aria-hidden="true" />
              </button>
            ) : (
              turn.source && <small>{sourceLabel[turn.source]}</small>
            )}
          </li>
        ))}
        {busy === "turn" && (
          <li className="roleplay-turn is-partner is-waiting">
            <span className="roleplay-speaker">{scenario.partner.name}</span>
            <p>正在回复…</p>
          </li>
        )}
      </ol>

      {error && (
        <div className="script-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {atLimit ? (
        <p className="script-note">
          已达到 {MAX_USER_TURNS} 轮。结束后查看建议吧。
        </p>
      ) : (
        <section className="roleplay-compose" aria-label="我的回复">
          <label htmlFor="roleplay-draft">
            用英文回复（{turns}/{MAX_USER_TURNS} 轮）
          </label>
          <textarea
            id="roleplay-draft"
            lang="en"
            value={draft}
            maxLength={MAX_TURN_CHARS}
            rows={3}
            disabled={busy !== null}
            onChange={(event) => {
              setDraft(event.target.value);
              if (source === "transcript") setSource("edited");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey))
                void send();
            }}
          />
          <div className="script-actions">
            <button
              type="button"
              className="primary-button"
              disabled={!draft.trim() || busy !== null}
              onClick={() => void send()}
            >
              <Send size={15} aria-hidden="true" /> 发送
            </button>
            <span className="script-note">
              {draft.length}/{MAX_TURN_CHARS}
            </span>
          </div>
          <SpeechDraft
            sessionKey={session.id}
            disabled={busy !== null}
            suspended={suspended}
            notify={notify}
            onConfirm={(value) => {
              setDraft(value.slice(0, MAX_TURN_CHARS));
              setSource("transcript");
            }}
          />
          <details className="roleplay-hints">
            <summary>需要提示？看看可用的说法</summary>
            <ul>
              {scenario.keyExpressions.map((item) => (
                <li key={item} lang="en">
                  {item}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}

      <div className="script-actions">
        <button
          type="button"
          className="secondary-button"
          // Unsent text would be left out of the review: send or clear it first.
          disabled={turns < 1 || busy !== null || draft.trim() !== ""}
          onClick={() => void finish()}
        >
          {busy === "finish"
            ? "正在生成建议…"
            : busy === "turn"
              ? "等对方回复后再结束"
              : "结束并查看建议"}
        </button>
        {busy === null && turns > 0 && draft.trim() !== "" && (
          <p className="script-note">
            输入框里还有没发送的话：先发送，或清空后再结束。
          </p>
        )}
      </div>
    </div>
  );
}
