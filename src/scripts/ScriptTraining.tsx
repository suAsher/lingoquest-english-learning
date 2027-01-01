import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Mic,
  Repeat,
  Square,
  Volume2,
} from "lucide-react";
import SpeakingRecorder from "../components/SpeakingRecorder";
import PronunciationPractice from "../pronunciation/PronunciationPractice";
import type { ApiCall } from "../account/api";
import { saveRecording } from "../recordings/storage";
import { compareScript } from "./compare";
import { scriptReport } from "./report";
import { countWords, hasPiece, scriptSentences, togglePieces } from "./model";
import { attemptHistory, sentenceAttempts } from "./practice";
import useScriptPlayback from "./useScriptPlayback";
import { useScriptVoices } from "./useScriptVoices";
import ScriptRecognition from "./ScriptRecognition";
import ScriptWordPractice, {
  ScriptWordText,
  type WordListening,
} from "./ScriptWordPractice";
import type { PracticeWord } from "./word-practice-model";
import type {
  ScriptAttempt,
  ScriptComparison,
  ScriptInput,
  ScriptSource,
} from "./types";
const sourceName: Record<ScriptSource, string> = {
  recognition: "语音转写核对",
  edited: "编辑后的文字核对",
  typed: "手动文字核对",
  self: "录音后自查",
};
export default function ScriptTraining({
  input,
  id,
  profileId,
  api,
  busy,
  suspended,
  onSave,
  notify,
}: {
  input: ScriptInput;
  id: string;
  profileId: string;
  api?: ApiCall;
  busy: boolean;
  suspended: boolean;
  onSave: (input: ScriptInput) => Promise<boolean>;
  notify: (message: string) => void;
}) {
  const practice = useMemo(() => scriptSentences(input.text), [input.text]);
  const sentences = useMemo(
    () => practice.map((sentence) => sentence.text),
    [practice],
  );
  const [index, setIndex] = useState(0),
    [scope, setScope] = useState<"sentence" | "full">("sentence"),
    [slow, setSlow] = useState(false),
    [tool, setTool] = useState<"assessment" | "record" | "recognition">(
      api ? "assessment" : "record",
    ),
    [epoch, setEpoch] = useState(0);
  const [recognitionDirty, setRecognitionDirty] = useState(false);
  const [selectedWord, setSelectedWord] = useState<PracticeWord | null>(null);
  const [captureActive, setCaptureActive] = useState(false),
    [preserved, setPreserved] = useState(false),
    [leaveWarning, setLeaveWarning] = useState(false);
  const [ready, setReady] = useState(false),
    [ack, setAck] = useState(false),
    [recognizing, setRecognizing] = useState(false),
    [checked, setChecked] = useState<{
      result: ScriptComparison;
      source: ScriptSource;
      notes: string[];
    } | null>(null);
  const voices = useScriptVoices();
  const playback = useScriptPlayback({
    sentences: selectedWord ? [selectedWord.text, sentences[index]] : sentences,
    suspended,
    sessionKey: `${id}:${scope}:${index}:${selectedWord?.start ?? "sentence"}`,
    preferredVoiceURI: voices.preferredVoiceURI,
  });
  const target =
    selectedWord?.text ?? (scope === "full" ? input.text : sentences[index]);
  const targetKey = selectedWord
    ? `word:${index}:${selectedWord.start}`
    : `${scope}:${index}`;
  const protectedAudio = captureActive || (ready && !preserved);
  const maySwitch = () => {
    if (!protectedAudio && !recognizing && !recognitionDirty) return true;
    setLeaveWarning(true);
    notify(
      tool === "assessment"
        ? "请先取消或等待本次跟读校验，再切换练习。"
        : "请先保存或下载本次录音，或明确放弃，再切换练习。",
    );
    return false;
  };
  useEffect(() => {
    const leave = (event: Event) => {
      if (protectedAudio || recognizing || recognitionDirty) {
        event.preventDefault();
        setLeaveWarning(true);
        notify(
          tool === "assessment"
            ? "跟读校验正在进行，请先取消或等待结果，再离开讲稿。"
            : "本次录音或转写尚未保留，请先处理后再离开讲稿。",
        );
      }
    };
    const update = (event: Event) => {
      if (protectedAudio || recognizing || recognitionDirty)
        (event as CustomEvent).detail?.waitUntil?.(Promise.resolve(false));
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (protectedAudio || recognitionDirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("lingoquest:before-leave-scripts", leave);
    window.addEventListener("lingoquest:prepare-update", update);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("lingoquest:before-leave-scripts", leave);
      window.removeEventListener("lingoquest:prepare-update", update);
      window.removeEventListener("beforeunload", unload);
    };
  }, [protectedAudio, recognizing, recognitionDirty, notify, tool]);
  const stop = () => {
    playback.stop();
    setEpoch((value) => value + 1);
    setReady(false);
    setPreserved(false);
    setCaptureActive(false);
    setAck(false);
    setRecognizing(false);
    setRecognitionDirty(false);
  };
  const move = (next: number) => {
    if (!maySwitch()) return;
    stop();
    setIndex(next);
    setSelectedWord(null);
    setChecked(null);
  };
  const switchScope = (next: "sentence" | "full") => {
    if ((next === scope && !selectedWord) || !maySwitch()) return;
    stop();
    setScope(next);
    setSelectedWord(null);
    setChecked(null);
  };
  useEffect(() => {
    if (suspended) {
      setAck(false);
    }
  }, [suspended]);
  const saveAttempt = async (
    source: ScriptSource,
    result?: ScriptComparison,
    completed = false,
  ) => {
    const at = new Date().toISOString();
    const whole: ScriptAttempt = {
      id: crypto.randomUUID(),
      at,
      scope: "full",
      index: null,
      source,
      expectedWords: countWords(target),
      matchedWords: result?.matchedWords ?? 0,
      missingWords: result?.missingWords ?? 0,
      extraWords: result?.extraWords ?? 0,
      changedWords: result?.changedWords ?? 0,
      completed,
    };
    const difference = Boolean(
      result &&
      result.missingWords + result.changedWords + result.extraWords > 0,
    );
    const focus =
      difference && scope === "sentence"
        ? togglePieces(input.study.focusSentences, practice[index], true)
        : input.study.focusSentences;
    const success = await onSave({
      ...input,
      study: {
        ...input.study,
        focusSentences: focus,
        attempts: [
          ...input.study.attempts,
          ...(scope === "full"
            ? [whole]
            : sentenceAttempts(practice[index], source, at, result, () =>
                crypto.randomUUID(),
              )),
        ].slice(-20),
      },
    });
    if (success)
      notify(
        completed
          ? "这次完整朗读自查已保存。"
          : "这次文字核对已保存，不作为发音评分。",
      );
    return success;
  };
  const compare = async (
    text: string,
    source: "recognition" | "edited" | "typed",
  ) => {
    try {
      const result = compareScript(target, text);
      const report =
        source === "recognition" ? null : scriptReport(target, text);
      const notes = !report
        ? []
        : report.same && result.matchedWords !== result.expectedWords
          ? [
              ...(report.unsure.length
                ? report.unsure
                : ["意思和数字都一致，只是写法不同"]),
              ...report.notes,
            ]
          : [...report.figures, ...report.unsure, ...report.notes];
      setChecked({ result, source, notes });
      if (selectedWord) return true;
      return await saveAttempt(source, result);
    } catch (e) {
      notify(e instanceof Error ? e.message : "这段文字暂时无法核对。");
      return false;
    }
  };
  const mark = async (kind: "sentenceChecks" | "focusSentences") => {
    await onSave({
      ...input,
      study: {
        ...input.study,
        [kind]: togglePieces(input.study[kind], practice[index]),
      },
    });
  };
  const chooseTool = (next: "assessment" | "record" | "recognition") => {
    if (next === tool || !maySwitch()) return;
    stop();
    setTool(next);
  };
  const startPlayback = (
    start: number,
    mode: "all" | "sentence" | "loop",
    slowly: boolean,
  ) => {
    if (captureActive || recognizing) {
      setLeaveWarning(true);
      notify(
        tool === "assessment"
          ? "请先结束或取消跟读校验，再听示范。"
          : "请先结束录音或转写，再听示范。",
      );
      return;
    }
    playback.play(start, mode, slowly);
  };
  const play = (mode: "all" | "sentence" | "loop") =>
    startPlayback(mode === "all" ? 0 : index, mode, slow);
  const chooseWord = (word: PracticeWord | null) => {
    if (
      busy ||
      suspended ||
      word?.start === selectedWord?.start ||
      !maySwitch()
    )
      return;
    stop();
    setSelectedWord(word);
    setChecked(null);
  };
  const listenWord = (kind: WordListening) =>
    startPlayback(
      kind === "context" ? 1 : 0,
      kind === "loop" ? "loop" : "sentence",
      kind === "slow",
    );
  return (
    <section className="script-training" aria-label="讲稿训练">
      {leaveWarning && (
        <div className="script-confirm" role="alert">
          <p>
            {tool === "assessment"
              ? "跟读校验正在进行，请先取消或等待结果，再切换练习。"
              : "先保留本次录音或转写，再切换。你也可以明确放弃这次临时内容。"}
          </p>
          {ready && (
            <button
              onClick={() => {
                setPreserved(true);
                setLeaveWarning(false);
              }}
            >
              我已确认录音下载成功
            </button>
          )}
          <button
            onClick={() => {
              stop();
              setLeaveWarning(false);
            }}
          >
            {tool === "assessment"
              ? "取消本次跟读校验"
              : "放弃本次临时录音或转写"}
          </button>
          <button onClick={() => setLeaveWarning(false)}>继续当前练习</button>
        </div>
      )}
      <div className="script-tabs" role="group" aria-label="训练方式">
        <button
          aria-pressed={scope === "sentence"}
          onClick={() => switchScope("sentence")}
        >
          逐句练习
        </button>
        <button
          aria-pressed={scope === "full"}
          onClick={() => switchScope("full")}
        >
          整篇演练
        </button>
      </div>
      <div className="script-player">
        <div className="script-voice-control">
          <label>
            朗读声音
            <select
              value={
                voices.unavailablePreference ? "" : voices.preferredVoiceURI
              }
              disabled={suspended || voices.voices.length === 0}
              onChange={(event) => {
                playback.stop();
                voices.chooseVoice(event.target.value);
              }}
            >
              <option value="">自动选择</option>
              {voices.voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} · {voice.lang}
                </option>
              ))}
            </select>
          </label>
          <p>
            当前声音：
            {playback.playing && playback.voiceName
              ? playback.voiceName
              : voices.selectedVoice
                ? `${voices.selectedVoice.name} · ${voices.selectedVoice.lang}`
                : "尚未检测到可用英语音色"}
          </p>
          <p>选择声音后，点击下方示范按钮试听。</p>
          {voices.unavailablePreference && (
            <p>之前选择的声音当前不可用，已自动选择可用音色。</p>
          )}
          {voices.notice && <p role="status">{voices.notice}</p>}
        </div>
        <div className="script-player-top">
          <span>
            {scope === "full"
              ? "把整篇连起来"
              : `第 ${index + 1} / ${sentences.length} 句`}
          </span>
          {!selectedWord && (
            <label>
              <input
                type="checkbox"
                checked={slow}
                onChange={(e) => {
                  playback.stop();
                  setSlow(e.target.checked);
                }}
              />
              慢速播放
            </label>
          )}
        </div>
        {scope === "sentence" ? (
          <p className="script-current" lang="en" aria-label="当前练习句子">
            <ScriptWordText
              text={sentences[index]}
              selectedStart={selectedWord?.start}
              disabled={busy || suspended}
              onSelect={chooseWord}
            />
          </p>
        ) : (
          <div className="script-full-text">
            {sentences.map((sentence, n) => (
              <p
                key={n}
                lang="en"
                className={playback.currentIndex === n ? "is-playing" : ""}
              >
                {sentence}
              </p>
            ))}
          </div>
        )}
        {scope === "sentence" && (
          <p className="script-note">
            点句子里的单词，可以单独听、跟读，再放回原句。
          </p>
        )}
        {selectedWord && (
          <ScriptWordPractice
            word={selectedWord}
            disabled={busy || suspended}
            onListen={listenWord}
            onClose={() => chooseWord(null)}
            onStop={playback.stop}
          />
        )}
        {!selectedWord && (
          <div className="script-actions">
            <button
              className="primary-button"
              disabled={suspended}
              onClick={() => play(scope === "full" ? "all" : "sentence")}
            >
              <Volume2 size={17} />
              {scope === "full" ? "听全文示范" : "听这一句"}
            </button>
            {scope === "sentence" && (
              <>
                <button
                  className="secondary-button"
                  disabled={suspended}
                  onClick={() => play("loop")}
                >
                  <Repeat size={16} />
                  循环这一句
                </button>
                <button
                  className="text-button"
                  disabled={suspended}
                  onClick={() => play("all")}
                >
                  听全文示范
                </button>
              </>
            )}
            <button className="text-button" onClick={playback.stop}>
              <Square size={14} />
              停止示范
            </button>
          </div>
        )}
        {playback.playing && (
          <p role="status">
            {tool === "assessment"
              ? "正在播放跟读示范"
              : selectedWord
                ? playback.currentIndex === 1
                  ? "正在播放原句示范"
                  : `正在播放单词：${selectedWord.text}`
                : `正在播放第 ${(playback.currentIndex ?? 0) + 1} 句`}
            {!selectedWord && slow ? " · 慢速" : ""}
          </p>
        )}
        {playback.error && (
          <p role="alert" className="script-error">
            {playback.error}
          </p>
        )}
        {playback.notice && <p role="status">{playback.notice}</p>}
        <p className="script-note">
          示范使用设备英语语音；声音和离线可用性取决于设备。人名、公司名及缩写请结合实际读法确认。
        </p>
        {scope === "sentence" && (
          <>
            <div className="script-sentence-nav">
              <button
                disabled={index === 0 || busy}
                onClick={() => move(index - 1)}
              >
                <ChevronLeft size={16} />
                上一句
              </button>
              <select
                aria-label="选择练习句子"
                value={index}
                onChange={(e) => move(Number(e.target.value))}
              >
                {sentences.map((sentence, n) => (
                  <option key={n} value={n}>
                    {n + 1}. {sentence.slice(0, 65)}
                  </option>
                ))}
              </select>
              <button
                disabled={index === sentences.length - 1 || busy}
                onClick={() => move(index + 1)}
              >
                下一句
                <ChevronRight size={16} />
              </button>
            </div>
            {!selectedWord && (
              <div className="script-actions">
                <button
                  disabled={busy}
                  aria-pressed={hasPiece(
                    input.study.sentenceChecks,
                    practice[index],
                  )}
                  onClick={() => void mark("sentenceChecks")}
                >
                  <Check size={15} />
                  {hasPiece(input.study.sentenceChecks, practice[index])
                    ? "已自查读完这一句"
                    : "自查：这一句读完了"}
                </button>
                <button
                  disabled={busy}
                  aria-pressed={hasPiece(
                    input.study.focusSentences,
                    practice[index],
                  )}
                  onClick={() => void mark("focusSentences")}
                >
                  {hasPiece(input.study.focusSentences, practice[index])
                    ? "取消重点练习"
                    : "加入重点练习"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {input.study.focusSentences.length > 0 && (
        <div className="script-focus">
          <strong>重点重练</strong>
          {practice.map(
            (sentence, n) =>
              hasPiece(input.study.focusSentences, sentence) && (
                <button
                  key={n}
                  onClick={() => {
                    switchScope("sentence");
                    move(n);
                  }}
                >
                  第 {n + 1} 句
                </button>
              ),
          )}
        </div>
      )}
      <section className="script-response">
        <h3>
          <Mic size={20} />
          {selectedWord
            ? `跟读这个词：${selectedWord.text}`
            : scope === "full"
              ? "完整读一次，再回听"
              : "听一遍，然后自己说"}
        </h3>
        <div className="script-tabs" role="group" aria-label="练习工具">
          <button
            aria-pressed={tool === "assessment"}
            onClick={() => chooseTool("assessment")}
          >
            跟读校验
          </button>
          <button
            aria-pressed={tool === "record"}
            onClick={() => chooseTool("record")}
          >
            录音回听
          </button>
          <button
            aria-pressed={tool === "recognition"}
            onClick={() => chooseTool("recognition")}
          >
            转写与文字核对
          </button>
        </div>
        {tool === "assessment" ? (
          scope === "full" && !selectedWord ? (
            <div className="script-note">
              <p>
                发音校验每次最多30秒，请先逐句跟读校验，再连起来做整篇演练。
              </p>
              <button onClick={() => switchScope("sentence")}>
                切换到逐句校验
              </button>
            </div>
          ) : (
            <PronunciationPractice
              key={`${targetKey}:${epoch}`}
              referenceText={target}
              kind={selectedWord ? "word" : "sentence"}
              sessionKey={`${profileId}:${id}:${targetKey}:${epoch}`}
              api={api}
              suspended={suspended || busy || playback.playing}
              onBusyChange={setCaptureActive}
              onBeforeRecord={playback.stop}
              onListen={(text, slowly) => {
                if (!captureActive && !recognizing)
                  playback.playText(text, slowly);
              }}
            />
          )
        ) : tool === "record" ? (
          <>
            <SpeakingRecorder
              key={`${targetKey}:${epoch}`}
              prompt={target}
              filename={`${input.title}-${selectedWord ? `单词-${selectedWord.text}` : scope === "full" ? "整篇" : `第${index + 1}句`}`}
              maxSeconds={selectedWord ? 30 : scope === "full" ? 600 : 120}
              suspended={suspended || playback.playing}
              onReadyChange={(value) => {
                setReady(value);
                setAck(false);
              }}
              onCaptureChange={setCaptureActive}
              onPreserved={(reason) => {
                if (reason === "saved") {
                  setPreserved(true);
                  setLeaveWarning(false);
                } else {
                  setLeaveWarning(true);
                }
              }}
              onBeforeRecord={() => {
                playback.stop();
                setPreserved(false);
              }}
              onSave={async (blob, mime) => {
                try {
                  await saveRecording(profileId, {
                    taskId: `script:${id}:${targetKey}`,
                    title: selectedWord
                      ? `${input.title} · 单词 ${selectedWord.text}`.slice(
                          0,
                          160,
                        )
                      : input.title,
                    prompt: target.slice(0, 500),
                    blob,
                    mime,
                  });
                  notify("录音已保存在本机，可在“我的”录音库管理。");
                  return true;
                } catch (e) {
                  notify(
                    e instanceof Error
                      ? e.message
                      : "录音未能保存，请先下载保留。",
                  );
                  return false;
                }
              }}
            />
            {!selectedWord && scope === "full" && (
              <div className="script-completion">
                <label>
                  <input
                    type="checkbox"
                    checked={ack}
                    disabled={!ready || busy || suspended}
                    onChange={(e) => setAck(e.target.checked)}
                  />
                  我已回听录音，确认全文读完
                </label>
                <button
                  className="primary-button"
                  disabled={!ready || !ack || busy || suspended}
                  onClick={() =>
                    void saveAttempt("self", undefined, true).then(() =>
                      setAck(false),
                    )
                  }
                >
                  记录这次完整朗读
                </button>
                <p className="script-note">
                  这是你的朗读自查，不代表系统已判定发音正确。未下载或保存的录音离开后会丢失。
                </p>
              </div>
            )}
          </>
        ) : (
          <ScriptRecognition
            key={`${targetKey}:${epoch}`}
            sessionKey={`${id}:${targetKey}`}
            disabled={busy}
            suspended={suspended || playback.playing}
            onBeforeStart={playback.stop}
            onListeningChange={setRecognizing}
            onDraftDirtyChange={setRecognitionDirty}
            onConfirm={compare}
          />
        )}
        {recognizing && (
          <p role="status">正在收集你的朗读文字，结束后再核对。</p>
        )}
      </section>
      {checked && (
        <section className="script-comparison" aria-label="文字核对结果">
          <h3>
            {selectedWord
              ? `单词核对 · ${sourceName[checked.source]}`
              : sourceName[checked.source]}
          </h3>
          {selectedWord ? (
            <p>
              {checked.result.missingWords +
                checked.result.changedWords +
                checked.result.extraWords ===
              0
                ? "文字与所选词一致，可以继续放回原句练习。"
                : "文字与所选词存在差异，请确认转写内容，再听示范重试。"}{" "}
              这不等于发音正确，也不是发音评分。
            </p>
          ) : (
            <p>
              匹配 {checked.result.matchedWords} /{" "}
              {checked.result.expectedWords} 词 · 疑似漏词{" "}
              {checked.result.missingWords} · 替换 {checked.result.changedWords}{" "}
              · 多读 {checked.result.extraWords}
            </p>
          )}
          {checked.notes.map((note) => (
            <p key={note} role="status">
              {note}。
            </p>
          ))}
          <div className="script-diff" lang="en">
            {checked.result.tokens.map((token, n) => (
              <span
                key={n}
                className={`script-token-${token.kind}`}
                title={
                  token.kind === "missing"
                    ? "疑似漏词"
                    : token.kind === "extra"
                      ? "识别多出的词"
                      : token.kind === "changed"
                        ? `原稿：${token.expected}`
                        : "文字匹配"
                }
              >
                {token.kind === "changed" ? (
                  <>
                    <del>{token.actual}</del>
                    <ins>{token.expected}</ins>
                  </>
                ) : (
                  (token.expected ?? token.actual)
                )}
              </span>
            ))}
          </div>
          <p className="script-note">
            黄色为疑似漏词，红色为替换，灰色为多读；识别错误也可能造成差异。姓名、缩写请人工复核，文字一致不等于发音正确。
          </p>
        </section>
      )}
      {!selectedWord && (
        <section className="script-history">
          <h3>
            <Headphones size={18} />
            最近的练习
          </h3>
          {input.study.attempts.length === 0 ? (
            <p>先练一句，留下你的第一条记录。</p>
          ) : (
            <ol>
              {attemptHistory(practice, input.study.attempts).map((attempt) => (
                <li key={attempt.id}>
                  <strong>
                    {attempt.scope === "full"
                      ? "整篇"
                      : `第 ${(attempt.index ?? 0) + 1} 句`}{" "}
                    · {sourceName[attempt.source]}
                  </strong>
                  <span>
                    {attempt.completed
                      ? "已自查完整读完"
                      : `文字匹配 ${attempt.matchedWords} / ${attempt.expectedWords}，不评价发音`}
                  </span>
                  <time dateTime={attempt.at}>
                    {new Date(attempt.at).toLocaleString("zh-CN")}
                  </time>
                </li>
              ))}
            </ol>
          )}
          <p className="script-note">
            最多保留最近 20 次。自查、手打和语音转写分别记录。
          </p>
        </section>
      )}
    </section>
  );
}
