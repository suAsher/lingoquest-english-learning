import { useEffect, useRef, useState } from "react";
import { Diamond, Flag, Pause, Play, Shield, X } from "lucide-react";
import type { DefenseAction, DefenseState } from "../defense/types";
import DefenseLobby from "./DefenseLobby";
import DefenseBattle from "./DefenseBattle";
import DefenseResults from "./DefenseResults";
import DefenseCamp, { type CampContext } from "./DefenseCamp";
import DefenseGuide from "./DefenseGuide";
import type { AdventureState } from "../adventure/types";
import type { ExpeditionChoice } from "./DefenseSetup";
import "../styles/defense.css";
export interface DefenseGameProps {
  state: DefenseState;
  onAction: (action: DefenseAction) => Promise<boolean>;
  onClose: () => void;
  onUnit?: (unitId: string) => void;
  notify: (message: string) => void;
  suspended?: boolean;
  paused: boolean;
  onPauseChange: (paused: boolean) => void;
  adventure?: AdventureState;
  onEncounter?: (context: CampContext) => void;
  onGuideDismiss?: (value: boolean) => Promise<boolean>;
}
export default function DefenseGame({
  state,
  onAction,
  onClose,
  onUnit,
  notify,
  suspended = false,
  paused,
  onPauseChange,
  adventure,
  onEncounter,
  onGuideDismiss,
}: DefenseGameProps) {
  const [view, setView] = useState<"lobby" | "run">(
    state.run ? "run" : "lobby",
  );
  const [busy, setBusy] = useState(false),
    [issue, setIssue] = useState("");
  const [replacement, setReplacement] = useState<{
    stage: number;
    choice?: ExpeditionChoice;
  } | null>(null);
  const operating = useRef(false),
    mounted = useRef(true),
    dialog = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const replacementRef = useRef(replacement);
  replacementRef.current = replacement;
  const suspendedRef = useRef(suspended);
  suspendedRef.current = suspended;
  const stop = () => window.speechSynthesis?.cancel();
  useEffect(() => {
    mounted.current = true;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    const hidden = () => {
      if (document.hidden) stop();
    };
    const key = (event: KeyboardEvent) => {
      if (suspendedRef.current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (operating.current) return;
        stop();
        if (replacementRef.current !== null) setReplacement(null);
        else closeRef.current();
      }
      if (event.key !== "Tab") return;
      const focusRoot =
        dialog.current?.querySelector<HTMLElement>('[role="alertdialog"]') ??
        dialog.current;
      const nodes = Array.from(
        focusRoot?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), summary, [tabindex="0"]',
        ) ?? [],
      ).filter((node) => {
        const closed = node.closest("details:not([open])");
        return !closed || closed.firstElementChild === node;
      });
      const first = nodes[0],
        last = nodes.at(-1);
      const outside = !focusRoot?.contains(document.activeElement);
      if (
        event.shiftKey &&
        (outside ||
          document.activeElement === first ||
          document.activeElement === focusRoot)
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (outside ||
          document.activeElement === last ||
          document.activeElement === focusRoot)
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    document.addEventListener("keydown", key);
    return () => {
      mounted.current = false;
      stop();
      document.body.style.overflow = overflow;
      previous?.focus();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (suspended || paused) stop();
  }, [suspended, paused]);
  const action = async (next: DefenseAction) => {
    if (operating.current || suspended) return false;
    operating.current = true;
    setBusy(true);
    setIssue("");
    try {
      if (!(await onAction(next)))
        throw new Error("这一步没有保存，请重试。原来的战局仍保留着。");
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "这一步没有保存，请重试。";
      if (mounted.current) {
        setIssue(message);
        notify(message);
      }
      return false;
    } finally {
      operating.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const begin = async (
    stage: number,
    replace = false,
    choice?: ExpeditionChoice,
  ) => {
    const unfinished =
      state.run &&
      ["draft", "prepare", "battle", "camp"].includes(state.run.phase);
    if (unfinished && !replace) {
      setReplacement({ stage, choice });
      onPauseChange(true);
      return;
    }
    if (
      await action({
        type: "start",
        stage,
        ...(replace ? { replace: true } : {}),
        ...(choice?.captain && choice.captain !== "ranger"
          ? { captain: choice.captain }
          : {}),
        ...(choice?.difficulty && choice.difficulty !== "story"
          ? { difficulty: choice.difficulty }
          : {}),
      })
    ) {
      setReplacement(null);
      setView("run");
      stop();
      onPauseChange(false);
    }
  };
  const lobby = () => {
    stop();
    onPauseChange(true);
    setView("lobby");
  };
  const resume = () => {
    stop();
    setView("run");
    onPauseChange(false);
  };
  const exit = () => {
    stop();
    onPauseChange(true);
    onClose();
  };
  useEffect(() => {
    dialog.current?.scrollTo?.({ top: 0, behavior: "smooth" });
  }, [state.run?.id, state.run?.phase, view]);
  useEffect(() => {
    if (replacement !== null)
      dialog.current
        ?.querySelector<HTMLElement>('[role="alertdialog"] button')
        ?.focus();
  }, [replacement]);
  const run = state.run,
    showRun = view === "run" && run;
  const finished = run?.phase === "victory" || run?.phase === "defeat";
  return (
    <div
      className="defense-game"
      role="dialog"
      aria-modal="true"
      aria-label="星语守城"
      aria-hidden={suspended ? true : undefined}
      inert={suspended ? true : undefined}
      ref={dialog}
      tabIndex={-1}
    >
      <div className="defense-shell">
        <header className="defense-topbar">
          <div className="defense-brand">
            <span>
              <Shield size={20} />
            </span>
            <div>
              <strong>星语守城</strong>
              <small>LEXICON GUARDIANS</small>
            </div>
          </div>
          <div className="defense-topbar-actions">
            <span className="defense-shard">
              <Diamond size={15} />
              {state.shards}
            </span>
            {showRun && (
              <button
                className="defense-icon-button"
                aria-label="返回星球大厅"
                onClick={lobby}
                disabled={busy}
              >
                <Flag size={18} />
              </button>
            )}
            {showRun && !finished && (
              <button
                className="defense-icon-button"
                aria-label={paused ? "恢复战斗" : "暂停战斗"}
                onClick={() => onPauseChange(!paused)}
                disabled={busy || suspended}
              >
                {paused ? <Play size={18} /> : <Pause size={18} />}
              </button>
            )}
            <button
              className="defense-icon-button defense-exit"
              aria-label="保存并退出星语守城"
              onClick={exit}
              disabled={busy}
            >
              <X size={21} />
            </button>
          </div>
        </header>
        {issue && (
          <div className="defense-save-error" role="alert">
            {issue}
          </div>
        )}
        <main className="defense-content">
          {!showRun ? (
            <DefenseLobby
              state={state}
              adventure={adventure}
              busy={busy || suspended}
              onStart={(stage, choice) => void begin(stage, false, choice)}
              onResume={resume}
              onAction={action}
            />
          ) : finished ? (
            <DefenseResults
              state={state}
              busy={busy || suspended}
              onStart={(stage) =>
                void begin(stage, false, {
                  captain: state.run!.captain,
                  difficulty: state.run!.difficulty,
                })
              }
              onLobby={lobby}
              onUnit={onUnit}
              notify={notify}
            />
          ) : run?.phase === "camp" ? (
            <DefenseCamp
              run={run}
              busy={busy || suspended}
              onAction={action}
              onEncounter={onEncounter}
            />
          ) : (
            <>
              {adventure && (
                <DefenseGuide
                  adventure={adventure}
                  busy={busy || suspended}
                  compact={run?.phase === "battle"}
                  onDismiss={onGuideDismiss}
                />
              )}
              <DefenseBattle
                state={state}
                busy={busy}
                paused={paused}
                suspended={suspended}
                onAction={action}
                onPauseChange={onPauseChange}
                notify={notify}
              />
            </>
          )}
        </main>
      </div>
      {replacement !== null && (
        <div className="defense-confirm-backdrop">
          <section
            className="defense-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="defense-confirm-title"
          >
            <span className="defense-eyebrow">A NEW EXPEDITION</span>
            <h2 id="defense-confirm-title">重新开始这一局？</h2>
            <p>
              当前未完成的阵容、波次和遗物会被新战斗替换。已获得的碎晶、成长和通关记录都会保留。
            </p>
            <button
              className="defense-button"
              disabled={busy}
              onClick={() =>
                void begin(replacement.stage, true, replacement.choice)
              }
            >
              确认替换并出发
            </button>
            <button
              className="defense-button defense-button-subtle"
              disabled={busy}
              onClick={() => setReplacement(null)}
            >
              保留原来的战斗
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
