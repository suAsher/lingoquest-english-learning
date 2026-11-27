import { useEffect, useRef, useState } from "react";
import { Headphones, Volume2 } from "lucide-react";
import type { PracticeUnit } from "./content-types";
import {
  playPracticeAudio,
  playPracticeSequence,
  stopPracticeAudio,
} from "./audio";

export default function PracticeListening({
  unit,
  subtitles,
  disabled,
  notify,
  onSubtitles,
  onSubmit,
}: {
  unit: PracticeUnit;
  subtitles: boolean;
  disabled: boolean;
  notify: (message: string) => void;
  onSubtitles: () => void;
  onSubmit: (answer: string) => void;
}) {
  const [answer, setAnswer] = useState("");
  const [played, setPlayed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [playing, setPlaying] = useState(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  const play = async () => {
    const id = ++generation.current;
    setPlaying(true);
    const completed = await playPracticeSequence(
      unit.dialogue.map((line) => line.en),
      notify,
      slow,
    );
    if (generation.current !== id) return;
    setPlaying(false);
    if (completed) setPlayed(true);
  };
  return (
    <div className="practice-listening">
      <div className="practice-scene-heading">
        <Headphones size={28} />
        <h2>先听听，发生了什么</h2>
        <p>先听大意，不用记住每一个词。</p>
      </div>
      <div className="practice-audio-actions">
        <button
          className="primary-button"
          disabled={disabled}
          onClick={() => void play()}
        >
          <Volume2 size={20} />
          播放完整对话
        </button>
        <button
          className="practice-soft-button"
          disabled={disabled}
          aria-pressed={slow}
          onClick={() => setSlow(!slow)}
        >
          {slow ? "恢复正常语速" : "放慢一点"}
        </button>
      </div>
      <p className="practice-note">
        原创对话 · 合成配音{playing ? " · 正在播放" : ""}
      </p>
      {playing && (
        <button
          className="practice-text-button"
          onClick={() => stopPracticeAudio()}
        >
          停止播放
        </button>
      )}
      {!subtitles ? (
        <button
          className="practice-text-button"
          disabled={disabled}
          onClick={onSubtitles}
        >
          展开对照字幕
        </button>
      ) : (
        <div className="practice-transcript">
          <p className="practice-note">
            这次会记为阅读辅助，之后还可以补练纯听音。
          </p>
          {unit.dialogue.map((line, index) => (
            <div className="practice-dialogue-line" key={`${index}-${line.en}`}>
              <span>{line.speaker}</span>
              <p lang="en">{line.en}</p>
              <p>{line.zh}</p>
              <button
                className="practice-text-button"
                aria-label={`听第 ${index + 1} 句`}
                disabled={disabled}
                onClick={() => playPracticeAudio(line.en, notify, slow)}
              >
                <Volume2 size={16} />
                听这句
              </button>
            </div>
          ))}
        </div>
      )}
      <fieldset className="practice-listen-check" disabled={disabled}>
        <legend>{unit.listen.prompt}</legend>
        {unit.listen.options.map((option) => (
          <label key={option} className={answer === option ? "selected" : ""}>
            <input
              type="radio"
              name="practice-listening-answer"
              value={option}
              checked={answer === option}
              onChange={() => setAnswer(option)}
            />
            <span>{option}</span>
          </label>
        ))}
      </fieldset>
      <button
        className="primary-button practice-wide"
        disabled={disabled || !answer || (!played && !subtitles)}
        onClick={() => onSubmit(answer)}
      >
        提交理解
      </button>
      {!played && !subtitles && (
        <p className="practice-note">播放对话或展开字幕后，再试着回答。</p>
      )}
    </div>
  );
}
