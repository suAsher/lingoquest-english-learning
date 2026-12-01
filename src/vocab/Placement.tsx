import { useEffect, useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
import { playPlacementLine, playWord, stopVocabAudio } from "./audio";
import { VOCAB_SIZE, bandOf, distractors, shuffled } from "./engine";
import {
  placementListening,
  placementSentences,
  samplePlacement,
  scorePlacement,
  sentenceTokens,
  type PlacementAnswer,
} from "./placement-model";
import type { PlacementResult, VocabWord } from "./types";

type Phase = "intro" | "sound" | "sight" | "listening" | "sentences" | "result";

interface Props {
  words: VocabWord[];
  seed: number;
  notify: (message: string) => void;
  onFinish: (result: PlacementResult) => void;
  onCancel: () => void;
}

/** About eight minutes: words by ear, words by eye, four listening items, six sentences. */
export default function Placement({
  words,
  seed,
  notify,
  onFinish,
  onCancel,
}: Props) {
  const sample = useMemo(() => samplePlacement(seed), [seed]);
  const [phase, setPhase] = useState<Phase>("intro");
  const [index, setIndex] = useState(0);
  const [sound, setSound] = useState<PlacementAnswer[]>([]);
  const [sight, setSight] = useState<PlacementAnswer[]>([]);
  const [listening, setListening] = useState<PlacementAnswer[]>([]);
  const [sentences, setSentences] = useState<boolean[]>([]);
  const [built, setBuilt] = useState<number[]>([]);
  const [result, setResult] = useState<PlacementResult | null>(null);

  const total =
    sample.sound.length +
    sample.sight.length +
    placementListening.length +
    placementSentences.length;
  const done =
    sound.length + sight.length + listening.length + sentences.length;

  const rank =
    phase === "sound"
      ? sample.sound[index]
      : phase === "sight"
        ? sample.sight[index]
        : 0;
  const word = rank ? words[rank - 1] : undefined;
  const options = useMemo(() => {
    if (!rank) return [];
    const others = distractors(rank, seed, (item) => words[item - 1].zh);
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

  const bar = (
    <div className="vocab-progress" aria-label={`已完成 ${done}/${total}`}>
      <span style={{ width: `${(done / total) * 100}%` }} />
    </div>
  );

  if (phase === "intro")
    return (
      <section className="vocab-card" aria-label="定级测试">
        <h2>定级测试 · 约 8 分钟</h2>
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
        <div className="vocab-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => setPhase("sound")}
          >
            开始
          </button>
          <button type="button" onClick={onCancel}>
            以后再测
          </button>
        </div>
      </section>
    );

  if ((phase === "sound" || phase === "sight") && word) {
    const pick = (value: PlacementAnswer) => {
      if (phase === "sound") {
        setSound((list) => [...list, value]);
        advance(sample.sound.length, "sight");
      } else {
        setSight((list) => [...list, value]);
        advance(sample.sight.length, "listening");
      }
    };
    return (
      <section className="vocab-card" aria-label="定级测试">
        {bar}
        <header>
          <small>
            {phase === "sound" ? "第 1 部分 · 只听声音" : "第 2 部分 · 看单词"}
          </small>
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
        <div className="vocab-options" role="group" aria-label="选项">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              className="vocab-option"
              onClick={() => pick(option === rank)}
            >
              {words[option - 1].zh}
            </button>
          ))}
          <button
            type="button"
            className="vocab-option is-unknown"
            onClick={() => pick(null)}
          >
            {phase === "sound" ? "没听出来" : "不认识"}
          </button>
        </div>
      </section>
    );
  }

  if (phase === "listening") {
    const item = placementListening[index];
    const pick = (value: PlacementAnswer) => {
      setListening((list) => [...list, value]);
      advance(placementListening.length, "sentences");
    };
    return (
      <section className="vocab-card" aria-label="定级测试">
        {bar}
        <header>
          <small>第 3 部分 · 听一段话（{index + 1}/4）</small>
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
        <div className="vocab-options" role="group" aria-label="选项">
          {item.options.map((option, optionIndex) => (
            <button
              key={option}
              type="button"
              className="vocab-option"
              onClick={() => pick(optionIndex === item.answer)}
            >
              {option}
            </button>
          ))}
          <button
            type="button"
            className="vocab-option is-unknown"
            onClick={() => pick(null)}
          >
            没听懂
          </button>
        </div>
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
      if (index + 1 < placementSentences.length) setIndex(index + 1);
      else {
        setResult(
          scorePlacement({
            sample,
            sound,
            sight,
            listening,
            sentences: next,
            at: new Date().toISOString(),
          }),
        );
        setPhase("result");
      }
    };
    return (
      <section className="vocab-card" aria-label="定级测试">
        {bar}
        <header>
          <small>第 4 部分 · 排出句子（{index + 1}/6）</small>
        </header>
        <p className="vocab-question">{sentence.zh}</p>
        <div className="vocab-built" lang="en" aria-label="你排的句子">
          {built.length === 0 && (
            <span className="vocab-placeholder">点下面的词</span>
          )}
          {built.map((id) => (
            <button
              key={id}
              type="button"
              className="vocab-token"
              onClick={() =>
                setBuilt((list) => list.filter((item) => item !== id))
              }
            >
              {tokens.find((t) => t.id === id)!.text}
            </button>
          ))}
        </div>
        <div
          className="vocab-bank"
          lang="en"
          role="group"
          aria-label="可用的词"
        >
          {tokens
            .filter((token) => !built.includes(token.id))
            .map((token) => (
              <button
                key={token.id}
                type="button"
                className="vocab-token"
                onClick={() => setBuilt((list) => [...list, token.id])}
              >
                {token.text}
              </button>
            ))}
        </div>
        <div className="vocab-actions">
          <button
            type="button"
            className="primary-button"
            disabled={built.length !== tokens.length}
            onClick={() => submit(false)}
          >
            确定
          </button>
          <button type="button" onClick={() => submit(true)}>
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
          <li>
            <strong>约 {result.heard}</strong>
            <span>听得出（最常用 {VOCAB_SIZE} 词里）</span>
          </li>
          <li>
            <strong>约 {result.seen}</strong>
            <span>看得懂（最常用 {VOCAB_SIZE} 词里）</span>
          </li>
          <li>
            <strong>
              {result.listening.correct}/{result.listening.answered}
            </strong>
            <span>听一段话</span>
          </li>
          <li>
            <strong>
              {result.sentences.correct}/{result.sentences.answered}
            </strong>
            <span>排句子</span>
          </li>
        </ul>
        {result.seen - result.heard >= 200 && (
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
        <div className="vocab-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => onFinish(result)}
          >
            按这个结果开始
          </button>
        </div>
      </section>
    );
  }
  return null;
}
