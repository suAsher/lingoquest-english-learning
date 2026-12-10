import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Briefcase, Layers, Trash2 } from "lucide-react";
import { ApiError, type ApiCall } from "../account/api";
import { localDate } from "../learning/engine";
import { createRoleplayApi } from "./api";
import CardReview from "./CardReview";
import { dueCards, ROLEPLAY_CONSENT_VERSION } from "./model";
import RoleplayConversation from "./RoleplayConversation";
import RoleplayDebrief from "./RoleplayDebrief";
import { findScenario, roleplayScenarios } from "./scenarios";
import { useGuestSignIn } from "../account/guest-entry";
import type {
  CardDeck,
  RoleplayCapabilities,
  RoleplayScenarioId,
  RoleplaySession,
  RoleplaySummary,
} from "./types";
import "./roleplay.css";

type View =
  | { kind: "home" }
  | { kind: "session"; session: RoleplaySession }
  | { kind: "cards" };

const reasonText = {
  not_configured: "AI 口语对话还没有在服务器上开通，目前可以继续使用其他练习。",
  quota_reached:
    "今天的对练次数已用完，明天再来吧。已有的复盘和表达卡仍可查看。",
};

export default function RoleplayStudio({
  api,
  notify,
  suspended = false,
}: {
  api?: ApiCall;
  notify: (message: string) => void;
  suspended?: boolean;
}) {
  const client = useMemo(() => (api ? createRoleplayApi(api) : null), [api]);
  const [view, setView] = useState<View>({ kind: "home" });
  const [caps, setCaps] = useState<RoleplayCapabilities | null>(null);
  const [recent, setRecent] = useState<RoleplaySummary[]>([]);
  const [deck, setDeck] = useState<CardDeck | null>(null);
  const [consent, setConsent] = useState(false);
  const [starting, setStarting] = useState<RoleplayScenarioId | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!client) return;
    try {
      const [nextCaps, nextRecent, nextDeck] = await Promise.all([
        client.capabilities(),
        client.list(),
        client.cards(),
      ]);
      setCaps(nextCaps);
      setRecent(nextRecent);
      setDeck(nextDeck);
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "暂时无法读取对练记录。",
      );
    }
  }, [client]);

  const openSignIn = useGuestSignIn();
  useEffect(() => {
    if (view.kind === "home") void refresh();
  }, [refresh, view.kind]);

  // Each screen (list, conversation, review, cards) starts at the top.
  const screen =
    view.kind === "session"
      ? `session:${view.session.id}:${view.session.status}`
      : view.kind;
  useEffect(() => {
    window.scrollTo?.({ top: 0, behavior: "instant" });
  }, [screen]);

  if (!client)
    return (
      <div className="script-studio roleplay-studio">
        <Heading />
        <section className="roleplay-guest" aria-label="登录后使用">
          <h2>登录后就能和 AI 对话</h2>
          <p>
            对话由服务器上的模型生成，所以需要账号（免费注册，只要账号名和密码）。其他练习不登录也能用。
          </p>
          {openSignIn && (
            <button
              type="button"
              className="primary-button"
              onClick={openSignIn}
            >
              登录 / 注册
            </button>
          )}
          <div className="roleplay-guest-sample" aria-label="对话示例">
            <small>示例 · 在咖啡店点单</small>
            <p lang="en">
              <strong>Barista:</strong> Hi there! What can I get for you today?
            </p>
            <p lang="en">
              <strong>你:</strong> Could I get a large latte, please?
            </p>
            <p lang="en">
              <strong>Barista:</strong> Sure. Hot or iced?
            </p>
            <small>
              结束后会看到：哪些目标完成了、哪句可以说得更自然、3
              个可以带走的表达。
            </small>
          </div>
          <p className="script-note">
            {roleplayScenarios.length} 个场景：
            {roleplayScenarios.map((item) => item.titleZh).join("、")}。
          </p>
        </section>
      </div>
    );

  const start = async (scenarioId: RoleplayScenarioId) => {
    if (!consent || starting) return;
    setStarting(scenarioId);
    setError("");
    try {
      const session = await client.create(
        crypto.randomUUID(),
        scenarioId,
        caps?.consentVersion ?? ROLEPLAY_CONSENT_VERSION,
      );
      setView({ kind: "session", session });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "暂时无法开始对练。");
    } finally {
      setStarting(null);
    }
  };

  const open = async (id: string) => {
    try {
      setView({ kind: "session", session: await client.get(id) });
    } catch (reason) {
      if (
        reason instanceof ApiError &&
        ["ROLEPLAY_UNREADABLE", "ROLEPLAY_NOT_FOUND"].includes(reason.code)
      )
        setRecent((items) => items.filter((item) => item.id !== id));
      setError(reason instanceof Error ? reason.message : "暂时无法打开记录。");
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("删除这次对练和复盘？删除后无法恢复。")) return;
    try {
      await client.remove(id);
      setRecent((items) => items.filter((item) => item.id !== id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除失败，请重试。");
    }
  };

  if (view.kind === "session") {
    const session = view.session;
    const setSession = (next: RoleplaySession) =>
      setView({ kind: "session", session: next });
    return (
      <div className="script-studio roleplay-studio">
        <button
          type="button"
          className="text-button"
          onClick={() => setView({ kind: "home" })}
        >
          ← 返回场景列表
        </button>
        {session.status === "finished" ? (
          <RoleplayDebrief
            api={client}
            session={session}
            onAgain={() => {
              setView({ kind: "home" });
              void start(session.scenarioId);
            }}
            onBack={() => setView({ kind: "home" })}
          />
        ) : (
          <RoleplayConversation
            api={client}
            session={session}
            onChange={setSession}
            onFinished={setSession}
            notify={notify}
            suspended={suspended}
          />
        )}
      </div>
    );
  }

  if (view.kind === "cards" && deck)
    return (
      <div className="script-studio roleplay-studio">
        <CardReview
          api={client}
          deck={deck}
          onDeck={setDeck}
          onDone={() => setView({ kind: "home" })}
        />
      </div>
    );

  const due = deck ? dueCards(deck.cards, localDate()).length : 0;
  const available = caps?.enabled === true;
  return (
    <div className="script-studio roleplay-studio">
      <Heading />
      {error && (
        <div className="script-error" role="alert">
          <p>{error}</p>
        </div>
      )}
      {caps && !available && caps.reason && (
        <p className="script-note" role="status">
          {reasonText[caps.reason]}
        </p>
      )}
      {available && (
        <p className="script-note">
          今天还可以发送 {caps.remainingTurns} 次回复。每次对练最多{" "}
          {caps.maxUserTurns} 轮。
        </p>
      )}

      {deck && deck.cards.length > 0 && (
        <button
          type="button"
          className="practice-review-preview"
          onClick={() => setView({ kind: "cards" })}
        >
          <Layers size={25} aria-hidden="true" />
          <span>
            <strong>表达卡复习</strong>
            <small>
              共 {deck.cards.length} 张，今天到期 {due} 张。
            </small>
          </span>
          <ArrowRight size={19} aria-hidden="true" />
        </button>
      )}

      <label className="roleplay-consent">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
        />
        <span>
          我知道对话文字会发送到本站服务器和模型服务处理，保存 30
          天后自动删除。我不会输入真实姓名、电话、密码、合同或公司内部数据。
        </span>
      </label>

      {(
        [
          ["daily", "生活场景"],
          ["work", "职场场景"],
        ] as const
      ).map(([category, heading]) => (
        <section key={category} aria-label={heading}>
          <h2 className="roleplay-group">{heading}</h2>
          <ul className="roleplay-scenarios">
            {roleplayScenarios
              .filter((scenario) => scenario.category === category)
              .map((scenario) => (
                <li key={scenario.id}>
                  <h2>{scenario.titleZh}</h2>
                  <p>{scenario.goalZh}</p>
                  <small>
                    对方：{scenario.partner.name} · 难度 {scenario.level}
                  </small>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={!available || !consent || starting !== null}
                    onClick={() => void start(scenario.id)}
                  >
                    {starting === scenario.id ? "正在开始…" : "开始对练"}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}

      {recent.length > 0 && (
        <section aria-labelledby="roleplay-recent-title">
          <h2 id="roleplay-recent-title">最近的对练</h2>
          <ul className="roleplay-recent">
            {recent.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => void open(item.id)}>
                  {findScenario(item.scenarioId)?.titleZh ?? item.scenarioId} ·{" "}
                  {item.status === "finished" ? "查看复盘" : "继续"}（
                  {item.userTurns} 轮）
                </button>
                <button
                  type="button"
                  aria-label="删除这次对练"
                  onClick={() => void remove(item.id)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Heading() {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">
          <Briefcase size={14} aria-hidden="true" /> AI role-play
        </span>
        <h1>AI 口语对话</h1>
        <p>
          和 AI
          扮演的店员、邻居、医生、客户或同事用英文聊几句（生活和职场场景都有），结束后看有原话依据的建议。
        </p>
      </div>
    </div>
  );
}
