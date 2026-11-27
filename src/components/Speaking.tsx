import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Mic,
  Square,
  Volume2,
} from "lucide-react";
import type { Word } from "../learning/types";
import { isCorrect } from "../learning/engine";
import { speak } from "./ui";

interface RecognitionResult {
  results: { [index: number]: { [index: number]: { transcript: string } } };
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionResult) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const phrases = [
  {
    emoji: "👋",
    scene: "第一次见面",
    en: "Nice to meet you.",
    zh: "很高兴认识你。",
    tip: "Nice to meet you 是初次见面时很自然的问候，试着微笑着说出来。",
  },
  {
    emoji: "☕",
    scene: "在咖啡馆",
    en: "I would like a coffee, please.",
    zh: "请给我一杯咖啡。",
    tip: "I would like… 比 I want… 更礼貌。please 让你的请求更友好。",
  },
  {
    emoji: "🧭",
    scene: "问一问方向",
    en: "Where is the beach?",
    zh: "海滩在哪里？",
    tip: "Where is…? 可以用来询问任何地方的位置，替换 beach 就能问不同地点。",
  },
  {
    emoji: "🌤️",
    scene: "聊聊今天",
    en: "I am happy today.",
    zh: "我今天很开心。",
    tip: "I am… 可以介绍自己的状态。happy（开心）、tired（累）、hungry（饿）都能替换。",
  },
  {
    emoji: "🛍️",
    scene: "逛逛小店",
    en: "How much is it?",
    zh: "这个多少钱？",
    tip: "购物时指向你感兴趣的物品，说 How much is it? 就可以了。",
  },
];

export default function Speaking({
  notify,
  initialPhrase,
}: {
  notify: (message: string) => void;
  initialPhrase?: Word;
}) {
  const practicePhrases = initialPhrase
    ? [
        {
          emoji: "💬",
          scene: "从刚才的情景，继续说一句",
          en: initialPhrase.english,
          zh: initialPhrase.meaning,
          tip: "先听示范，再移开视线说一次。想象自己就在刚才的场景里，试着把这句话送给面前的人。",
        },
        ...phrases.filter((item) => item.en !== initialPhrase.english),
      ]
    : phrases;
  const [index, setIndex] = useState(0),
    [input, setInput] = useState(""),
    [feedback, setFeedback] = useState(""),
    [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const phrase = practicePhrases[index];
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      recognition.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  const move = (next: number) => {
    recognition.current?.abort();
    clearTimeout(timer.current);
    setListening(false);
    setIndex(next);
    setInput("");
    setFeedback("");
  };
  const record = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const constructor =
      (window as SpeechWindow).SpeechRecognition ??
      (window as SpeechWindow).webkitSpeechRecognition;
    if (!constructor) {
      setFeedback(
        "这个浏览器暂不支持语音转写。可以先跟读，再在下面输入这句话来练习。",
      );
      return;
    }
    const instance = new constructor();
    recognition.current = instance;
    instance.lang = "en-US";
    instance.interimResults = false;
    instance.maxAlternatives = 1;
    instance.onresult = (event) => {
      setInput(event.results[0][0].transcript);
      setFeedback("听到了！可以检查转写文本，也可以自己修改。");
    };
    instance.onerror = (event) => {
      setListening(false);
      setFeedback(
        event.error === "not-allowed"
          ? "麦克风未获授权。你可以在设备设置中允许，或直接用文字练习。"
          : "这次没有听清。再试一次，或使用文字练习吧。",
      );
    };
    instance.onend = () => {
      setListening(false);
      clearTimeout(timer.current);
    };
    try {
      instance.start();
      setListening(true);
      setFeedback("正在听你说话… 一句话就好。");
      timer.current = setTimeout(() => instance.stop(), 20000);
    } catch {
      setFeedback("麦克风暂时无法开启，请使用文字练习。");
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <Mic size={15} /> A SAFE PLACE TO SPEAK
          </div>
          <h1>先开口，自信就会慢慢来。</h1>
          <p>没有分数，没有比较。听一听，然后试着说出你的第一句话。</p>
        </div>
        <span className="gentle-label">
          <Headphones size={14} /> 情景跟读
        </span>
      </div>
      <div className="speaking-layout">
        <section className="speaking-card">
          <div className="speaking-scene">
            <span>{phrase.emoji}</span>
            <div>
              <span className="small-label">
                LITTLE CONVERSATION {String(index + 1).padStart(2, "0")}
              </span>
              <h3>{phrase.scene}</h3>
            </div>
            <span className="speaking-pagination">
              {index + 1} / {practicePhrases.length}
            </span>
          </div>
          <div className="speaking-phrase">
            <span className="quote-mark">“</span>
            <h2>{phrase.en}</h2>
            <p>{phrase.zh}</p>
            <div className="listen-buttons">
              <button
                className="secondary-button"
                onClick={() => speak(phrase.en, notify)}
              >
                <Volume2 size={17} />
                听示范
              </button>
              <button
                className="text-button"
                onClick={() => speak(phrase.en, notify, true)}
              >
                慢速播放
              </button>
            </div>
          </div>
          <div className="speaking-mic">
            <button
              className={`mic-button ${listening ? "recording" : ""}`}
              onClick={record}
              aria-label={listening ? "停止跟读" : "开始跟读"}
            >
              {listening ? <Square size={25} /> : <Mic size={29} />}
            </button>
            <strong>
              {listening ? "正在听，慢慢说…" : "点一下，试着说出来"}
            </strong>
            <span>语音转写由浏览器提供，可能联网处理；不保存录音。</span>
          </div>
          <div className="speaking-text">
            <label htmlFor="practice-input">转写文本 / 文字练习</label>
            <div>
              <input
                id="practice-input"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setFeedback("");
                }}
                maxLength={200}
                placeholder="也可以在这里输入这句英语…"
              />
              <button
                className="icon-button"
                disabled={!input.trim()}
                aria-label="检查表达"
                onClick={() =>
                  setFeedback(
                    isCorrect(input, phrase.en)
                      ? "句子一致，表达正确！试着脱离文字再说一次吧。这不是发音评分。"
                      : `可以再试一次。参考表达：${phrase.en}（转写可能有误，这不是发音评分。）`,
                  )
                }
              >
                <ArrowRight size={20} />
              </button>
            </div>
            <p className="speaking-feedback" role="status">
              {feedback}
            </p>
          </div>
          <div className="speaking-nav">
            <button
              className="text-button"
              disabled={index === 0}
              onClick={() => move(index - 1)}
            >
              <ChevronLeft size={17} />
              上一句
            </button>
            <span>每天一句，也是一种进步。</span>
            <button
              className="text-button"
              disabled={index === practicePhrases.length - 1}
              onClick={() => move(index + 1)}
            >
              下一句
              <ChevronRight size={17} />
            </button>
          </div>
        </section>
        <aside className="speaking-tips">
          <span>💡</span>
          <h3>说得自然的小秘密</h3>
          <p>{phrase.tip}</p>
          <hr />
          <h3>把这句话用起来</h3>
          <p>
            先听两遍，跟读一遍。最后移开视线，想象自己就在这个场景里，再说一次。
          </p>
          <div className="quiet-note">
            当前提供设备朗读、语音转写与文字核对。语音转写不等于发音评估，跟读不计入
            XP。
          </div>
        </aside>
      </div>
    </>
  );
}
