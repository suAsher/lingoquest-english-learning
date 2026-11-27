import { useState } from "react";
import {
  ArrowRight,
  Check,
  Eye,
  RotateCcw,
  Sprout,
  Volume2,
} from "lucide-react";
import { allWords as words } from "../learning/catalog";
import { getDueWords } from "../learning/engine";
import type { Progress, Word } from "../learning/types";
import { Dialog, speak } from "./ui";
import VocabularyCollection from "./VocabularyCollection";
import type { SharedProps } from "./Dashboard";
import type { ApiCall } from "../account/api";
import PronunciationPractice from "../pronunciation/PronunciationPractice";
import { targetKind } from "../pronunciation/result";
import useScriptPlayback from "../scripts/useScriptPlayback";

export default function Review({
  progress,
  navigate,
  notify,
  onReview,
  api,
  suspended = false,
}: SharedProps & {
  onReview: (id: string, remembered: boolean) => Promise<boolean>;
  api?: ApiCall;
  suspended?: boolean;
}) {
  const [queue, setQueue] = useState<Word[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [count, setCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [assessing, setAssessing] = useState(false);
  const [assessmentBusy, setAssessmentBusy] = useState(false);
  const due = getDueWords(progress);
  const learned = words.filter((word) => progress.reviews[word.id]);
  const current = queue?.[0];
  const playback = useScriptPlayback({
    sentences: current ? [current.english] : [],
    sessionKey: current?.id,
    suspended,
  });
  const grade = async (remembered: boolean) => {
    if (!current || saving || assessmentBusy) return;
    setSaving(true);
    try {
      if (await onReview(current.id, remembered)) {
        setCount(count + 1);
        setQueue(queue!.slice(1));
        setFlipped(false);
        setAssessing(false);
        playback.stop();
      }
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <Sprout size={15} /> YOUR MEMORY GARDEN
          </div>
          <h1>把学过的，变成自己的。</h1>
          <p>记忆需要一次次相遇。我们会在合适的时候，提醒你温习。</p>
        </div>
        <span className="gentle-label">{learned.length} 个词句已收集</span>
      </div>
      <section className="review-banner">
        <div className="review-sprout">🌱</div>
        <div>
          <span className="small-label">SPACED REPETITION</span>
          <h2>
            {due.length
              ? `今天，有 ${due.length} 个词句想见你。`
              : learned.length
                ? "记忆正在悄悄生长。"
                : "为你的英语，种下第一颗种子。"}
          </h2>
          <p>
            {due.length
              ? "先回忆，再揭晓。记不住也没关系，我们会再见。"
              : learned.length
                ? "今天没有到期词句。明天再来，或继续探索新的一站。"
                : "完成一站冒险，遇见的词句会自动收进背包。"}
          </p>
          <button
            className="primary-button"
            onClick={() => {
              if (due.length) {
                setQueue(due);
                setCount(0);
                setFlipped(false);
              } else navigate("map");
            }}
          >
            {due.length ? "开始今日复习" : "去探索新的一站"}
            <ArrowRight size={17} />
          </button>
        </div>
      </section>
      <div className="section-heading">
        <h2>我的词句收藏</h2>
        <span className="small-label">
          复习间隔逐步延长至 1、3、7、14、30 天
        </span>
      </div>
      {learned.length === 0 ? (
        <div className="empty-state">
          <span>🎒</span>
          <h3>背包还是空的，先去认识几个新朋友吧。</h3>
          <p>这里会保存你在冒险中遇见的单词和表达。</p>
          <button className="text-button" onClick={() => navigate("map")}>
            去第一站看看 <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <VocabularyCollection
          progress={progress}
          notify={notify}
          api={api}
          suspended={suspended || Boolean(queue)}
        />
      )}
      {queue && (
        <Dialog
          onClose={() => {
            playback.stop();
            setAssessing(false);
            setAssessmentBusy(false);
            setQueue(null);
          }}
          title="记忆复习"
        >
          <div className="review-player">
            <span className="eyebrow">A LITTLE RECALL, A STRONGER MEMORY</span>
            {current ? (
              <>
                <p className="review-count">
                  已温习 {count} 个 · 还有 {queue.length} 个
                </p>
                <div className="review-flashcard">
                  <span className="word-phonetic">{current.phonetic}</span>
                  <h2>{current.english}</h2>
                  <button
                    className="icon-button"
                    aria-label="朗读词卡"
                    disabled={assessmentBusy}
                    onClick={() => speak(current.english, notify)}
                  >
                    <Volume2 size={25} />
                  </button>
                  {flipped ? (
                    <div className="flashcard-answer">
                      <h3>{current.meaning}</h3>
                      <p>{current.example}</p>
                      <small>{current.translation}</small>
                    </div>
                  ) : (
                    <p>它是什么意思？先在心里想一想。</p>
                  )}
                </div>
                <button
                  className="text-button"
                  aria-label="跟读校验当前词卡"
                  aria-expanded={assessing}
                  disabled={assessmentBusy}
                  onClick={() => {
                    playback.stop();
                    setAssessing(!assessing);
                  }}
                >
                  {assessing ? "收起跟读校验" : "跟读校验"}
                </button>
                {assessing && (
                  <PronunciationPractice
                    key={current.id}
                    referenceText={current.english}
                    kind={targetKind(current.english)}
                    sessionKey={`review:${current.id}`}
                    api={api}
                    suspended={suspended || saving || playback.playing}
                    onBusyChange={setAssessmentBusy}
                    onListen={playback.playText}
                    onBeforeRecord={playback.stop}
                  />
                )}
                {playback.playing && (
                  <button onClick={playback.stop}>停止示范</button>
                )}
                {playback.error && <p role="alert">{playback.error}</p>}
                {playback.notice && <p role="status">{playback.notice}</p>}
                {flipped ? (
                  <>
                    <p className="quiet-note">如实反馈，才能让复习更适合你。</p>
                    <div className="review-actions">
                      <button
                        className="secondary-button"
                        disabled={saving || assessmentBusy}
                        onClick={() => grade(false)}
                      >
                        <RotateCcw size={16} />
                        还不熟，再见一次
                      </button>
                      <button
                        className="primary-button"
                        disabled={saving || assessmentBusy}
                        onClick={() => grade(true)}
                      >
                        <Check size={17} />
                        我记得
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    className="primary-button"
                    onClick={() => setFlipped(true)}
                  >
                    <Eye size={17} />
                    揭晓意思
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="review-success">🌿</span>
                <h2>又一次相遇，记得更牢了。</h2>
                <p>你温习了 {count} 个词句。今天的小小努力，会慢慢积累起来。</p>
                <button
                  className="primary-button"
                  onClick={() => setQueue(null)}
                >
                  收好背包 <Check size={17} />
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
