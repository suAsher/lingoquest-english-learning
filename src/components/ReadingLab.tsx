import { useEffect, useState } from "react";
import { BookOpen, Mic, Square, Volume2 } from "lucide-react";
import type { LearningUnit, UnitStudy } from "../path/types";
import { speak } from "./ui";
import "../styles/graded-curriculum.css";

interface ReadingLabProps {
  unit: LearningUnit;
  notify: (message: string) => void;
  suspended?: boolean;
}

function foundationStudy(unit: LearningUnit): UnitStudy {
  const reading = unit.course.slides.at(-1);
  return {
    title: reading?.title ?? unit.title,
    paragraphs: [
      {
        en: reading?.en ?? unit.speaking.modelAnswer,
        zh: reading?.zh ?? unit.speaking.translation,
      },
    ],
    grammar: unit.course.slides.slice(0, 2).map((slide) => ({
      title: slide.title,
      explanation: slide.body,
      examples: [{ en: slide.en, zh: slide.zh }],
    })),
    retellCues: unit.speaking.checklist,
    transferPrompt: unit.speaking.prompt,
  };
}

export default function ReadingLab({
  unit,
  notify,
  suspended,
}: ReadingLabProps) {
  const [mode, setMode] = useState<"both" | "english" | "retell">("both");
  const study = unit.study ?? foundationStudy(unit);
  useEffect(() => {
    setMode("both");
    return () => window.speechSynthesis?.cancel();
  }, [unit.id]);
  useEffect(() => {
    if (suspended) window.speechSynthesis?.cancel();
  }, [suspended]);
  useEffect(() => {
    const stop = () => window.speechSynthesis?.cancel();
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  return (
    <section className="reading-lab" aria-label="课文精读">
      <div className="path-section-heading">
        <div>
          <span className="small-label">READ · NOTICE · RETELL</span>
          <h3 id={`reading-title-${unit.id}`}>
            <BookOpen size={20} /> 一篇短文，学会一种表达。
          </h3>
        </div>
        <span className="path-section-tag">原创课文精读</span>
      </div>
      <p className="reading-lab-intro">
        先读懂故事，发现句型，再遮住原文复述。最后，把同一种表达用到自己的生活里。
      </p>
      <div className="reading-mode-tabs" role="group" aria-label="精读显示方式">
        {(
          [
            ["both", "双语精读"],
            ["english", "纯英文"],
            ["retell", "提示复述"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            aria-pressed={mode === value}
            onClick={() => {
              window.speechSynthesis?.cancel();
              setMode(value);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "retell" ? (
        <div className="reading-retell" aria-label="脱稿复述提示">
          <h4>
            <Mic size={18} /> 原文已收起，试着把故事讲出来。
          </h4>
          <ol>
            {study.retellCues.map((cue) => (
              <li key={cue}>{cue}</li>
            ))}
          </ol>
          <div className="reading-transfer">
            <strong>换个场景，再用一次</strong>
            <p>{study.transferPrompt}</p>
          </div>
          <p className="path-evidence-note">
            在下方自主表达区录下自己的回答，允许停顿和重来。复述与自主表达不自动评分。
          </p>
        </div>
      ) : (
        <>
          <article className="reading-text" aria-label="课文正文">
            <div className="reading-text-title">
              <h4 lang="en">{study.title}</h4>
              <button
                className="mini-action"
                disabled={suspended}
                onClick={() =>
                  speak(
                    study.paragraphs.map((paragraph) => paragraph.en).join(" "),
                    notify,
                  )
                }
              >
                <Volume2 size={15} />
                朗读全文
              </button>
            </div>
            {study.paragraphs.map((paragraph, index) => (
              <div className="reading-paragraph" key={`${unit.id}-${index}`}>
                <span className="reading-paragraph-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <p lang="en">{paragraph.en}</p>
                  {mode === "both" && (
                    <p className="reading-translation">{paragraph.zh}</p>
                  )}
                </div>
                <button
                  className="icon-button"
                  aria-label={`朗读第${index + 1}段`}
                  disabled={suspended}
                  onClick={() => speak(paragraph.en, notify)}
                >
                  <Volume2 size={17} />
                </button>
              </div>
            ))}
            <button
              className="text-button reading-stop"
              onClick={() => window.speechSynthesis?.cancel()}
            >
              <Square size={12} />
              停止朗读
            </button>
          </article>
          <div className="reading-grammar" aria-label="语法与句型对比">
            {study.grammar.map((grammar) => (
              <article key={grammar.title}>
                <span className="small-label">PATTERN TO KEEP</span>
                <h4>{grammar.title}</h4>
                <p>{grammar.explanation}</p>
                {grammar.examples.map((example) => (
                  <blockquote key={example.en}>
                    <span lang="en">{example.en}</span>
                    {mode === "both" && <small>{example.zh}</small>}
                  </blockquote>
                ))}
                {grammar.contrast && (
                  <div className="reading-contrast">
                    <span>留意这个区别</span>
                    <p className="reading-wrong" lang="en">
                      <span>易错</span>
                      {grammar.contrast.wrong}
                    </p>
                    <p className="reading-correct" lang="en">
                      <span>改为</span>
                      {grammar.contrast.correct}
                    </p>
                    <small>{grammar.contrast.reason}</small>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
      <p className="path-evidence-note reading-method-note">
        采用短课文、句型对比与复述的经典精读方法，内容为本应用原创，不是《新概念英语》教材原文、官方课程或四册全套。朗读依赖设备英语语音资源。
      </p>
    </section>
  );
}
