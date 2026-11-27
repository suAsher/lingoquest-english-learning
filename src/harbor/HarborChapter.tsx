import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Volume2,
  LifeBuoy,
  Pause,
  Play,
  Check,
  Flag,
} from "lucide-react";
import type { HarborState, HarborAction } from "./types";
import { requestLine } from "./content";
import { speak } from "../components/ui";
import HarborScenes from "./HarborScenes";
import HarborBattle from "./HarborBattle";
import "./harbor.css";
import "./harbor-battle.css";
export interface HarborChapterProps {
  state?: HarborState;
  onAction: (a: HarborAction) => Promise<boolean>;
  onExit: () => void;
  notify: (message: string) => void;
  suspended?: boolean;
}
export default function HarborChapter({
  state,
  onAction,
  onExit,
  notify,
  suspended = false,
}: HarborChapterProps) {
  const run = state?.run;
  const dialog = useRef<HTMLElement>(null);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (suspendedRef.current) return;
      if (e.key === "Escape" && !flight.current) {
        e.preventDefault();
        exitRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const nodes = Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
        ) ?? [],
      );
      const first = nodes[0],
        last = nodes.at(-1),
        outside = !dialog.current?.contains(document.activeElement);
      if (
        e.shiftKey &&
        (outside ||
          document.activeElement === first ||
          document.activeElement === dialog.current)
      ) {
        e.preventDefault();
        last?.focus();
      } else if (
        !e.shiftKey &&
        (outside ||
          document.activeElement === last ||
          document.activeElement === dialog.current)
      ) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const blocked = useRef(false),
    flight = useRef(false),
    latest = useRef(run);
  latest.current = run;
  const [support, setSupport] = useState(false);
  const act = async (action: HarborAction) => {
    if (flight.current || suspended) return false;
    flight.current = true;
    setBusy(true);
    try {
      const ok = await onAction(action);
      if (!ok) {
        blocked.current = true;
        setPaused(true);
      }
      return ok;
    } catch {
      blocked.current = true;
      setPaused(true);
      notify("这一步尚未保存，请稍后重试。");
      return false;
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };
  const actionRef = useRef(act);
  actionRef.current = act;
  useEffect(() => {
    const stop = () => {
      blocked.current = true;
      setPaused(true);
    };
    const hidden = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("blur", stop);
    window.addEventListener("lingoquest:prepare-update", stop);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", stop);
      window.removeEventListener("lingoquest:prepare-update", stop);
      document.removeEventListener("visibilitychange", hidden);
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    if (suspended) {
      blocked.current = true;
      setPaused(true);
    }
  }, [suspended]);
  useEffect(() => {
    if (!run || run.phase !== "battle" || paused || suspended) return;
    const id = window.setInterval(() => {
      const r = latest.current;
      if (
        !r ||
        r.phase !== "battle" ||
        blocked.current ||
        flight.current ||
        document.hidden ||
        !document.hasFocus()
      )
        return;
      void actionRef.current({ type: "tick", runId: r.id, tick: r.tick });
    }, 500);
    return () => clearInterval(id);
  }, [run?.id, run?.phase, paused, suspended]);
  const resume = () => {
    if (!suspended) {
      blocked.current = false;
      setPaused(false);
    }
  };
  const exit = () => {
    blocked.current = true;
    setPaused(true);
    window.speechSynthesis?.cancel();
    onExit();
  };
  const hint = () => {
    setSupport((v) => !v);
    if (run && !support) void act({ type: "hint", runId: run.id });
  };
  const phaseName = {
    briefing: "海港 · 接到委托",
    order: "集市 · 购买物资",
    delivery: "灯塔 · 送达维修包",
    equipment: "码头 · 整理装备",
    battle: "灯塔 · 并肩守卫",
    debrief: "战后 · 向伙伴报平安",
    complete: "海港 · 今日旅程",
  };
  const welcome = !run || run.phase === "complete";
  return (
    <section
      className={`harbor-chapter ${run?.phase === "battle" ? "harbor-in-battle" : ""}`}
      aria-label="海港灯塔"
      role="dialog"
      aria-modal="true"
      ref={dialog}
      tabIndex={-1}
      inert={suspended}
      aria-hidden={suspended || undefined}
    >
      <header className="harbor-top">
        <button
          className="harbor-icon"
          onClick={exit}
          aria-label="保存并退出海港灯塔"
          disabled={busy}
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <span>第一章</span>
          <strong>{run ? phaseName[run.phase] : "海港灯塔"}</strong>
        </div>
        {run?.phase === "battle" && (
          <button
            className="harbor-icon"
            aria-label={paused ? "恢复战斗" : "暂停守卫灯塔"}
            disabled={suspended}
            onClick={() => {
              if (paused) resume();
              else {
                blocked.current = true;
                setPaused(true);
              }
            }}
          >
            {paused ? <Play size={19} /> : <Pause size={19} />}
          </button>
        )}
      </header>
      {welcome ? (
        <div className="harbor-welcome">
          <div
            className="harbor-landscape"
            role="img"
            aria-label="海港与灯塔的风景"
          />
          <div className="harbor-welcome-copy">
            <span className="harbor-kicker">THE HARBOR LIGHT</span>
            <h1>
              海雾升起之前，
              <br />
              把灯塔的光守住。
            </h1>
            <p>伙伴在码头等你。听一份委托，选一件装备，和小队一起守住海港。</p>
            {run?.phase === "complete" && (
              <p className="harbor-last">
                <Check size={17} />
                上一段旅程已保存 ·{" "}
                {run.outcome === "victory"
                  ? "灯塔仍然亮着"
                  : "可以调整装备，再试一次"}
                <br />
                下一次会换数量和交付地点。
              </p>
            )}
            <button
              className="harbor-primary"
              disabled={busy}
              onClick={async () => {
                setSupport(false);
                resume();
                if (await act({ type: "start" }))
                  speak(
                    requestLine({
                      quantity: ((state?.sequence ?? 0) % 4) % 2 === 0 ? 2 : 3,
                      gate:
                        (state?.sequence ?? 0) % 4 === 0 ||
                        (state?.sequence ?? 0) % 4 === 3
                          ? "left"
                          : "right",
                    }),
                    notify,
                  );
              }}
            >
              {run ? "再走一段新旅程" : "开始海港灯塔"}
              <ArrowRight size={18} />
            </button>
            <small>约 3–5 分钟 · 可随时续玩 · 无需麦克风</small>
            {state?.history.length ? (
              <p className="harbor-history">
                已走过 {state.history.length} 段旅程 ·{" "}
                {state.history.filter((r) => !r.assisted).length}{" "}
                次未使用参考（练习记录）
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <div className="harbor-story-progress" aria-label="章节步骤">
            {[
              "briefing",
              "order",
              "delivery",
              "equipment",
              "battle",
              "debrief",
            ].map((p, i) => (
              <span key={p} className={p === run.phase ? "active" : ""}>
                {i + 1}
              </span>
            ))}
          </div>
          {run.phase === "battle" ? (
            <HarborBattle
              run={run}
              busy={busy || suspended}
              paused={paused}
              onAction={act}
              onResume={resume}
            />
          ) : (
            <HarborScenes
              key={`${run.id}:${run.phase}`}
              run={run}
              busy={busy || suspended}
              support={support}
              onAction={act}
              notify={notify}
            />
          )}
          {run.phase !== "battle" && (
            <footer className="harbor-support">
              <button
                disabled={busy}
                onClick={() =>
                  speak(
                    run.phase === "briefing"
                      ? requestLine(run)
                      : run.phase === "order"
                        ? "Hello! What would you like?"
                        : run.phase === "debrief"
                          ? "What did you deliver, and where?"
                          : requestLine(run),
                    notify,
                  )
                }
                aria-label="重听伙伴的需求"
              >
                <Volume2 size={17} />
                重听
              </button>
              <button disabled={busy} aria-pressed={support} onClick={hint}>
                <LifeBuoy size={17} />
                {support ? "收起中文与参考" : "需要一点帮助"}
              </button>
            </footer>
          )}
          {run.feedback && (
            <p className="harbor-feedback" role="status">
              <Flag size={15} />
              {run.feedback}
            </p>
          )}
        </>
      )}
    </section>
  );
}
