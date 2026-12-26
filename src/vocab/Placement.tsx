import { useEffect, useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
import { playPlacementLine, playWord, stopVocabAudio } from "./audio";
import { CORE_SIZE, bandOf, distractors, shuffled } from "./engine";
import {
  clearPlacementDraft,
  loadPlacementDraft,
  savePlacementDraft,
  placementListening,
  placementSentences,
  placementTextTotal,
  placementTotal,
  samplePlacement,
  scorePlacement,
  sentenceTokens,
  type PlacementAnswer,
  type PlacementDraft,
} from "./placement-model";
import type { PlacementResult, VocabWord } from "./types";
import WordBoard from "./WordBoard";

type Phase = "intro" | PlacementDraft["phase"];

interface Props {
  accountId?: string;
  words: VocabWord[];
  seed: number;
  notify: (message: string) => void;
  onFinish: (result: PlacementResult) => Promise<boolean>;
  onCancel: () => void;
}

/** About eight minutes: words by ear, words by eye, four listening items, six sentences. */
export default function Placement({
  accountId,
  words,
  seed,
  notify,
  onFinish,
  onCancel,
}: Props) {
  const sample = useMemo(() => samplePlacement(seed), [seed]);
  const [draft] = useState(() => {
    const saved = loadPlacementDraft(accountId);
    return saved?.seed === seed ? saved : null;
  });
  const [phase, setPhase] = useState<Phase>(draft?.phase ?? "intro");
  /** "text": reading first, with listening left untested until it can be played. */
  const [order, setOrder] = useState(draft?.order);
  const [audio, setAudio] = useState(Boolean(draft?.audio));
  const [index, setIndex] = useState(draft?.index ?? 0);
  const [sound, setSound] = useState<PlacementAnswer[]>(draft?.sound ?? []);
  const [sight, setSight] = useState<PlacementAnswer[]>(draft?.sight ?? []);
  const [listening, setListening] = useState<PlacementAnswer[]>(
    draft?.listening ?? [],
  );
  const [sentences, setSentences] = useState<boolean[]>(draft?.sentences ?? []);
  const [confirmExit, setConfirmExit] = useState(false);
  // A new question appears under a still mouse: no hover highlight or focus ring until it moves.
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    setFresh(true);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [phase, index]);
  const [built, setBuilt] = useState<number[]>(draft?.built ?? []);
  const [saving, setSaving] = useState(false);
  const [storage, setStorage] = useState<
    "localStorage" | "sessionStorage" | null
  >(null);
  const reading = order === "text" && !audio;
  const result = useMemo(
    () =>
      phase === "result"
        ? scorePlacement({
            sample,
            // A few words heard before switching say nothing about listening yet.
            sound: reading ? [] : sound,
            sight,
            listening: reading ? [] : listening,
            sentences,
            at: new Date().toISOString(),
          })
        : null,
    [phase, sample, sound, sight, listening, sentences, reading],
  );

  const total = reading ? placementTextTotal : placementTotal;
  const heard = sound.length + listening.length;
  const done = sight.length + sentences.length + (reading ? 0 : heard);

  const rank =
    phase === "sound"
      ? sample.sound[index]
      : phase === "sight"
        ? sample.sight[index]
        : 0;
  const word = rank ? words[rank - 1] : undefined;
  const options = useMemo(() => {
    if (!rank) return [];
    const others = distractors(
      rank,
      seed,
      (item) => words[item - 1].zh,
      (item) => words[item - 1].zh,
    );
    return shuffled([rank, ...others], seed + rank);
  }, [rank, seed, words]);

  const sentence = phase === "sentences" ? placementSentences[index] : null;
  const tokens = useMemo(
    () =>
      sentence
        ? shuffled(
            sentenceTokens(sentence.answer).map((text, id) => ({ text, id })),
            seed + sentence.id,
          )
        : [],
    [sentence, seed],
  );

  useEffect(() => {
    if (phase === "sound" && word) playWord(word, notify);
    if (phase === "listening") {
      const item = placementListening[index];
      playPlacementLine(item.id, item.text, notify);
    }
    return stopVocabAudio;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index]);

  const advance = (length: number, nextPhase: Phase) => {
    if (index + 1 < length) setIndex(index + 1);
    else {
      setIndex(0);
      setPhase(nextPhase);
    }
  };

  useEffect(() => {
    if (phase === "intro") return;
    setStorage(
      savePlacementDraft(
        {
          seed,
          phase,
          index,
          sound,
          sight,
          listening,
          sentences,
          built,
          ...(order ? { order } : {}),
          ...(audio ? { audio } : {}),
        },
        accountId,
      ),
    );
  }, [
    accountId,
    seed,
    phase,
    index,
    sound,
    sight,
    listening,
    sentences,
    built,
    order,
    audio,
  ]);

  const exit = () => {
    stopVocabAudio();
    if (!(done + heard) || !storage) clearPlacementDraft(accountId);
    onCancel();
  };
  const bar = (
    <div className="placement-top">
      <div className="vocab-progress" aria-label={`已完成 ${done}/${total}`}>
        <span style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <span className="placement-count">
        第 {Math.min(done + 1, total)} / {total} 题
      </span>
      {confirmExit ? (
        <span
          className="placement-exit-confirm"
          role="group"
          aria-label="确认退出"
        >
          已答 {done} 题。
          {storage === "localStorage"
            ? "进度已保存在这台设备的浏览器里。"
            : storage === "sessionStorage"
              ? "可以在当前标签页继续，关闭后进度会丢失。"
              : "浏览器无法保存进度，退出后需重测。"}
          <button type="button" className="text-button" onClick={exit}>
            {storage ? "稍后继续" : "放弃进度并退出"}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => setConfirmExit(false)}
          >
            继续答题
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => (done === 0 ? exit() : setConfirmExit(true))}
        >
          {done ? "暂停测试" : "退出测试"}
        </button>
      )}
    </div>
  );

  /** Leaves listening for later, also in a test begun some time ago. */
  const later = !order && (phase === "sound" || phase === "listening") && (
    <div className="lq-actions">
      <button
        type="button"
        onClick={() => {
          stopVocabAudio();
          const words = sight.length < sample.sight.length;
          setOrder("text");
          setIndex(words ? sight.length : sentences.length);
          setPhase(words ? "sight" : "sentences");
        }}
      >
        现在不方便听，先做文字题
      </button>
    </div>
  );

  if (phase === "intro")
    return (
      <section className="vocab-card" aria-label="定级测试">
        <h2>定级测试 · {placementTotal} 题，约 8 分钟</h2>
        <p>
          可分几次完成，在这台设备上继续答题。现在不方便放声音，可以先做{" "}
          {placementTextTotal} 道文字题，听力以后再补。
        </p>
        <ol className="vocab-steps">
          <li>只听声音选意思（24 个词）</li>
          <li>看单词选意思（24 个词）</li>
          <li>听 4 段话，各答 1 题</li>
          <li>把 6 个句子排成正确顺序</li>
        </ol>
        <p className="script-note">
          不会的请选“不认识 /
          没听懂”，不要猜——猜对会让结果偏高，之后学的内容就会太难。结果只用来决定从哪里开始学，不是考试分数。
        </p>
        <div className="lq-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => setPhase("sound")}
          >
            开始
          </button>
          <button
            type="button"
            onClick={() => {
              setOrder("text");
              setPhase("sight");
            }}
          >
            先做文字题
          </button>
          <button type="button" onClick={exit}>
            以后再测
          </button>
        </div>
      </section>
    );

  if ((phase === "sound" || phase === "sight") && word) {
    const pick = (value: PlacementAnswer) => {
      if (phase === "sound") {
        setSound((list) => [...list, value]);
        advance(sample.sound.length, order ? "listening" : "sight");
      } else {
        setSight((list) => [...list, value]);
        advance(sample.sight.length, order ? "sentences" : "listening");
      }
    };
    return (
      <section className="vocab-card" aria-label="定级测试">
        {bar}
        <header>
          <small>{phase === "sound" ? "只听声音" : "看单词"}</small>
        </header>
        {phase === "sound" ? (
          <div className="vocab-listen">
            <button
              type="button"
              className="primary-button"
              onClick={() => playWord(word, notify)}
            >
              <Volume2 size={18} aria-hidden="true" /> 再听一遍
            </button>
          </div>
        ) : (
          <h2 lang="en">{word.word}</h2>
        )}
        <div
          className={`vocab-options${fresh ? " is-fresh" : ""}`}
          role="group"
          aria-label="选项"
          onMouseMove={() => fresh && setFresh(false)}
        >
          {options.map((option) => (
            <button
              key={`${rank}-${option}`}
              type="button"
              className="vocab-option"
              onClick={() => pick(option === rank)}
            >
              {words[option - 1].zh}
            </button>
          ))}
          <button
            key={`unknown-${rank}`}
            type="button"
            className="vocab-option is-unknown"
            onClick={() => pick(null)}
          >
            {phase === "sound" ? "没听出来" : "不认识"}
          </button>
        </div>
        {later}
      </section>
    );
  }

  if (phase === "listening") {
    const item = placementListening[index];
    const pick = (value: PlacementAnswer) => {
      setListening((list) => [...list, value]);
      advance(placementListening.length, order ? "result" : "sentences");
    };
    return (
      <section className="vocab-card" aria-label="定级测试">
        {bar}
        <header>
          <small>听一段话（{index + 1}/4）</small>
        </header>
        <div className="vocab-listen">
          <button
            type="button"
            className="primary-button"
            onClick={() => playPlacementLine(item.id, item.text, notify)}
          >
            <Volume2 size={18} aria-hidden="true" /> 再听一遍
          </button>
        </div>
        <p className="vocab-question">{item.questionZh}</p>
        <div
          className={`vocab-options is-stack${fresh ? " is-fresh" : ""}`}
          role="group"
          aria-label="选项"
          onMouseMove={() => fresh && setFresh(false)}
        >
          {item.options.map((option, optionIndex) => (
            <button
              key={`${item.id}-${option}`}
              type="button"
              className="vocab-option"
              onClick={() => pick(optionIndex === item.answer)}
            >
              {option}
            </button>
          ))}
          <button
            key={`unknown-${item.id}`}
            type="button"
            className="vocab-option is-unknown"
            onClick={() => pick(null)}
          >
            没听懂
          </button>
        </div>
        {later}
      </section>
    );
  }

  if (phase === "sentences" && sentence) {
    const submit = (skip: boolean) => {
      const attempt = built.map((id) => tokens.find((t) => t.id === id)!.text);
      const correct =
        !skip &&
        attempt.join(" ").toLowerCase() ===
          sentenceTokens(sentence.answer).join(" ").toLowerCase();
      const next = [...sentences, correct];
      setSentences(next);
      setBuilt([]);
      advance(placementSentences.length, "result");
    };
    return (
      <section className="vocab-card" aria-label="定级测试">
        {bar}
        <header>
          <small>排出句子（{index + 1}/6）</small>
        </header>
        <p className="vocab-question">{sentence.zh}</p>
        <WordBoard
          tokens={tokens}
          built={built}
          placeholder="点下面的词"
          onChange={setBuilt}
        />
        <div className="lq-actions">
          <button
            type="button"
            className="primary-button"
            disabled={built.length !== tokens.length}
            onClick={() => submit(false)}
          >
            确定
          </button>
          <button
            type="button"
            disabled={built.length === tokens.length}
            onClick={() => submit(true)}
          >
            不会，跳过
          </button>
        </div>
      </section>
    );
  }

  if (phase === "result" && result) {
    const band = bandOf(result.startRank);
    return (
      <section className="vocab-card" aria-label="定级结果">
        <h2>定级结果</h2>
        <ul className="vocab-result">
          {!reading && (
            <li>
              <strong>约 {result.heard}</strong>
              <span>听得出（最常用 {CORE_SIZE} 词里）</span>
            </li>
          )}
          <li>
            <strong>约 {result.seen}</strong>
            <span>看得懂（最常用 {CORE_SIZE} 词里）</span>
          </li>
          {!reading && (
            <li>
              <strong>
                {result.listening.correct}/{result.listening.answered}
              </strong>
              <span>听一段话</span>
            </li>
          )}
          <li>
            <strong>
              {result.sentences.correct}/{result.sentences.answered}
            </strong>
            <span>排句子</span>
          </li>
        </ul>
        {reading && (
          <p className="script-note">
            听力还没有测。方便放声音时，可以从词汇页接着测。
          </p>
        )}
        {!reading && result.seen - result.heard >= 200 && (
          <p className="script-note">
            你看得懂的词比听得出的多约 {result.seen - result.heard}{" "}
            个——这就是“看得懂、听不懂”。之后的词汇练习会先放声音、后给文字。
          </p>
        )}
        <p>
          建议从{" "}
          <strong>
            {band.id} {band.title}
          </strong>
          （第 {band.from}–{band.to}{" "}
          常用词）开始学新词；更靠前的词如果有不熟的，之后会补上。
        </p>
        <p className="script-note">
          这是抽样估计，每段只抽 6
          个词，误差不小；它不是词汇量认证，也不预测考试成绩。随时可以重测。
        </p>
        <div className="lq-actions">
          <button
            type="button"
            className="primary-button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              if (!(await onFinish(result))) setSaving(false);
            }}
          >
            {saving ? "正在保存…" : "按这个结果开始"}
          </button>
          {reading && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setAudio(true);
                const words = sound.length < sample.sound.length;
                setIndex(words ? sound.length : listening.length);
                setPhase(words ? "sound" : "listening");
              }}
            >
              现在接着测听力 · {placementTotal - placementTextTotal - heard} 题
            </button>
          )}
        </div>
      </section>
    );
  }
  return null;
}
