import { useState } from "react";
import { Copy, Turtle, Volume2 } from "lucide-react";
import { checkPractice, type PracticeCheck } from "./practice";
import type { PracticeItem, SentenceAnalysis } from "./schema";
import {
  blocksOf,
  detailOf,
  layersOf,
  ordersOf,
  rowsOf,
  type Block,
} from "./view-model";

type Mode = "simple" | "deep";

/** One sentence explained. Switching the view only shows other parts of the same answer. */
export default function SentenceView({
  analysis,
  speak,
  notify,
  generated = false,
  onPractice,
}: {
  analysis: SentenceAnalysis;
  speak: (text: string, slow?: boolean) => void;
  notify: (message: string) => void;
  /** Made by the service, and marked as such. */
  generated?: boolean;
  /** Opens a practice sentence as the next one to take apart. */
  onPractice?: (zh: string) => void;
}) {
  const [mode, setMode] = useState<Mode>("simple");
  const [chosen, setChosen] = useState<string | null>(null);
  const [layer, setLayer] = useState("");
  const { zh, en } = blocksOf(analysis);
  const layers = layersOf(analysis);
  const detail = chosen ? detailOf(analysis, chosen) : null;
  const deep = mode === "deep";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(analysis.translation);
      notify("英文已复制。");
    } catch {
      notify("没能复制，请长按英文选择后复制。");
    }
  };
  const cell = (block: Block) => {
    const on = block.id === chosen;
    const pair = detail?.ids.includes(block.id);
    const kin = detail?.kin.includes(block.id);
    const dim =
      (chosen && !on && !pair && !kin) || (layer && block.clause !== layer);
    return (
      <span key={block.id} className="sentence-cell">
        <button
          type="button"
          className={`sentence-block tone-${block.tone}${on ? " is-on" : ""}${pair ? " is-pair" : ""}${kin ? " is-kin" : ""}${dim ? " is-dim" : ""}`}
          aria-pressed={on}
          onClick={() => setChosen(on ? null : block.id)}
        >
          <span>{block.text}</span>
          <small lang="zh">{deep ? block.role : block.simple}</small>
        </button>
        {block.after}
      </span>
    );
  };
  const row = (list: Block[], label: string, lang: string) => (
    <div className="sentence-row" role="group" aria-label={label} lang={lang}>
      {deep
        ? rowsOf(list, analysis.phrases).map(({ key, phrase, blocks }) =>
            phrase ? (
              <div key={key} className="sentence-phrase" role="group">
                <small lang="zh">
                  {phrase.role} · {phrase.kind}
                </small>
                <div>{blocks.map(cell)}</div>
              </div>
            ) : (
              blocks.map(cell)
            ),
          )
        : list.map(cell)}
    </div>
  );
  const points = deep
    ? analysis.grammarPoints
    : analysis.grammarPoints.slice(0, 1);
  return (
    <article className="sentence-view">
      <section className="lq-card sentence-top">
        <p className="sentence-zh">{analysis.originalText}</p>
        <p className="sentence-en" lang="en">
          {analysis.translation}
        </p>
        <div className="lq-actions sentence-tools">
          <button type="button" onClick={() => speak(analysis.translation)}>
            <Volume2 size={17} aria-hidden="true" /> 听英文
          </button>
          <button
            type="button"
            onClick={() => speak(analysis.translation, true)}
          >
            <Turtle size={17} aria-hidden="true" /> 慢速
          </button>
          <button type="button" onClick={() => void copy()}>
            <Copy size={17} aria-hidden="true" /> 复制
          </button>
        </div>
        {analysis.ambiguityNotes.map((note) => (
          <p key={note} className="lq-note">
            {note}
          </p>
        ))}
        {analysis.alternativeTranslations.length > 0 && (
          <details>
            <summary>也可以这样说</summary>
            <ul className="sentence-list">
              {analysis.alternativeTranslations.map((item) => (
                <li key={item.en}>
                  <span lang="en">{item.en}</span>
                  {item.note && <small>{item.note}</small>}
                </li>
              ))}
            </ul>
          </details>
        )}
        {generated && (
          <p className="lq-note">
            AI 生成，已核对过每个词块都来自这句话，但解释仍可能有误。
          </p>
        )}
      </section>

      <div className="sentence-modes" role="group" aria-label="怎么看">
        {(
          [
            ["simple", "简单看"],
            ["deep", "深入学"],
          ] as const
        ).map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
          >
            {name}
          </button>
        ))}
      </div>

      <section className="lq-card">
        <h2>对着看</h2>
        <p className="lq-note">点一个词块，另一种语言里对应的部分会亮起来。</p>
        {layers.length > 0 && (
          <div className="sentence-layers">
            {layers.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={layer === item.id}
                onClick={() => {
                  setLayer(layer === item.id ? "" : item.id);
                  setChosen(null);
                }}
              >
                <strong>{item.name}</strong>
                <span>{item.zh}</span>
                <span lang="en">{item.en}</span>
                {item.note && <small>{item.note}</small>}
              </button>
            ))}
          </div>
        )}
        {row(zh, "中文的词块", "zh")}
        {row(en, "英文的词块", "en")}
        <div className="sentence-detail" aria-live="polite">
          {detail ? (
            <>
              <p>
                <strong lang={detail.side}>{detail.text}</strong>
                <span>{detail.simple}</span>
              </p>
              {deep && (
                <dl>
                  <div>
                    <dt>句子成分</dt>
                    <dd>
                      {detail.role}
                      {detail.roleEn && (
                        <small lang="en"> {detail.roleEn}</small>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>词性</dt>
                    <dd>{detail.pos}</dd>
                  </div>
                  {detail.clause && (
                    <div>
                      <dt>所在部分</dt>
                      <dd>{detail.clause}</dd>
                    </div>
                  )}
                </dl>
              )}
              {detail.detail && <p>{detail.detail}</p>}
              {deep && detail.phrase && (
                <p>
                  在短语
                  <b lang={detail.side}>「{detail.phrase.text}」</b>里。
                  {detail.phrase.kind}，整体作{detail.phrase.role}：
                  {detail.phrase.note}。
                </p>
              )}
              {detail.relations.map((item, i) => (
                <p key={i}>
                  <small className="sentence-relation">{item.label}</small>
                  {item.others && <span>{item.others}</span>}
                  {item.note && (
                    <small className="sentence-note">{item.note}</small>
                  )}
                </p>
              ))}
            </>
          ) : (
            <p className="lq-note">{analysis.simpleExplanation}</p>
          )}
        </div>
      </section>

      {analysis.wordOrderChanges.length > 0 && (
        <section className="lq-card">
          <h2>顺序怎么变</h2>
          {ordersOf(analysis).map((change) => (
            <div key={change.to} className="sentence-order">
              {change.from ? (
                <>
                  <small>换位置之前，这句本身也对</small>
                  <p lang="en">{change.from}</p>
                </>
              ) : (
                <>
                  <small>按中文的顺序排，只帮助理解，不是正确的英语</small>
                  <p lang="en" className="is-from">
                    {change.words.map((word, i) => (
                      <span key={i}>{word} </span>
                    ))}
                  </p>
                </>
              )}
              <small>英语这样说</small>
              <p lang="en" className="is-to">
                {change.to}
              </p>
              <small>{change.note}</small>
            </div>
          ))}
        </section>
      )}

      <section className="lq-card">
        <h2>为什么英语这样说</h2>
        {analysis.languageDifferences.map((item) => (
          <div key={item.title} className="sentence-why">
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </div>
        ))}
      </section>

      <section className="lq-card">
        <h2>{deep ? "用到的语法" : "最要紧的一条"}</h2>
        {deep && (
          <dl className="sentence-facts">
            <div>
              <dt>句型</dt>
              <dd>
                {analysis.sentencePatterns
                  .map(({ name, formula }) => `${name}：${formula}`)
                  .join("；")}
              </dd>
            </div>
            <div>
              <dt>时态</dt>
              <dd>
                {analysis.tenseAndAspect.name}。{analysis.tenseAndAspect.why}
              </dd>
            </div>
            <div>
              <dt>句子类型</dt>
              <dd>
                {analysis.sentenceType}，{analysis.voice}
              </dd>
            </div>
          </dl>
        )}
        {points.map((point, i) => (
          <details key={point.name} open={i < 1}>
            <summary>{point.name}</summary>
            <p>{point.summary}</p>
            {deep && <p className="sentence-formula">{point.formula}</p>}
            <p>{point.here}</p>
            {point.mistake && (
              <p className="sentence-mistake">
                <s lang="en">{point.mistake.wrong}</s>
                <b lang="en">{point.mistake.right}</b>
                <small>{point.mistake.why}</small>
              </p>
            )}
            <p className="sentence-example">
              <span lang="en">{point.example.en}</span>
              <small>{point.example.zh}</small>
            </p>
          </details>
        ))}
        {!deep && analysis.grammarPoints.length > 1 && (
          <button
            type="button"
            className="text-button"
            onClick={() => setMode("deep")}
          >
            还有 {analysis.grammarPoints.length - 1} 条，去“深入学”看
          </button>
        )}
      </section>

      {analysis.practiceItems.length > 0 && (
        <section className="lq-card">
          <h2>换一句试试</h2>
          <p className="lq-note">
            用同一条语法。说法不止一种，不一样不代表错。
          </p>
          {analysis.practiceItems.map((item) => (
            <Practice
              key={item.zh}
              item={item}
              speak={speak}
              onOpen={onPractice}
            />
          ))}
        </section>
      )}
    </article>
  );
}

function Practice({
  item,
  speak,
  onOpen,
}: {
  item: PracticeItem;
  speak: (text: string, slow?: boolean) => void;
  onOpen?: (zh: string) => void;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<PracticeCheck | null>(null);
  const [shown, setShown] = useState(false);
  return (
    <div className="sentence-practice">
      <p>{item.zh}</p>
      <textarea
        aria-label={`${item.zh} 用英语怎么说`}
        value={text}
        maxLength={200}
        rows={2}
        placeholder="先自己试着说，再核对"
        onChange={(event) => {
          setText(event.target.value);
          setResult(null);
        }}
      />
      {result && <p role="status">{result.message}</p>}
      {shown && (
        <div>
          <p lang="en">
            {item.en}{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => speak(item.en)}
            >
              听一遍
            </button>
          </p>
          {item.accepted.length > 0 && (
            <small lang="en">也可以：{item.accepted.join(" / ")}</small>
          )}
        </div>
      )}
      <div className="lq-actions">
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() => {
            const check = checkPractice(item, text);
            setResult(check);
            if (check.outcome !== "fix") setShown(true);
          }}
        >
          核对
        </button>
        {!shown ? (
          <button type="button" onClick={() => setShown(true)}>
            看参考答案
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setText("");
              setResult(null);
              setShown(false);
            }}
          >
            重新试一次
          </button>
        )}
        {shown && onOpen && (
          <button type="button" onClick={() => onOpen(item.zh)}>
            拆开这句
          </button>
        )}
      </div>
    </div>
  );
}
