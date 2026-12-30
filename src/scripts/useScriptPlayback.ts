import { useCallback, useEffect, useRef, useState } from "react";
import { getEnglishVoices, selectEnglishVoice } from "../speech/voices";
import { scriptPlaybackFailure } from "./script-playback-errors";

export type ScriptPlaybackMode = "all" | "sentence" | "loop";

function playbackChunks(text: string): string[] {
  const parts: string[] = [];
  let remaining = text.trim();
  while (remaining.length > 300) {
    const space = remaining.lastIndexOf(" ", 300);
    const end = space > 0 ? space : 300;
    parts.push(remaining.slice(0, end));
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) parts.push(remaining);
  return parts;
}

/** One utterance per sentence, with generation guards against late browser events. */
export function useScriptPlayback({
  sentences,
  suspended = false,
  sessionKey,
  preferredVoiceURI,
}: {
  sentences: string[];
  suspended?: boolean;
  sessionKey?: string | number;
  preferredVoiceURI?: string;
}) {
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [voiceName, setVoiceName] = useState("");
  const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const cleanup = useRef<() => void>(() => {});
  const alive = useRef(true);
  const stop = useCallback(() => {
    generation.current += 1;
    cleanup.current();
    cleanup.current = () => {};
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* Still release our queue. */
    }
    if (alive.current) {
      setPlaying(false);
      setCurrentIndex(null);
      setVoiceName("");
      setNotice("");
    }
  }, []);
  const fail = useCallback(
    (message: string) => {
      stop();
      if (alive.current) setError(message);
    },
    [stop],
  );
  const sentenceKey = JSON.stringify(sentences);
  useEffect(() => {
    stop();
    setError("");
    setNotice("");
  }, [sentenceKey, sessionKey, suspended, preferredVoiceURI, stop]);
  useEffect(() => {
    alive.current = true;
    const hidden = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    window.addEventListener("lingoquest:prepare-update", stop);
    return () => {
      alive.current = false;
      stop();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("lingoquest:prepare-update", stop);
    };
  }, [stop]);

  const playSequence = (
    source: string[],
    startIndex: number,
    mode: ScriptPlaybackMode,
    slow = false,
  ) => {
    stop();
    setError("");
    setNotice("");
    if (
      suspended ||
      !Number.isInteger(startIndex) ||
      !source[startIndex]?.trim()
    )
      return;
    const synthesis = window.speechSynthesis;
    if (!synthesis || typeof SpeechSynthesisUtterance === "undefined") {
      fail("这个设备暂不支持朗读，可以阅读稿件或换用支持英语语音的浏览器。");
      return;
    }
    const token = generation.current;
    const chunks = source.map(playbackChunks);
    const valid = () => alive.current && token === generation.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let utterance: SpeechSynthesisUtterance | null = null;
    let removeVoices = () => {};
    cleanup.current = () => {
      clearTimeout(timer);
      removeVoices();
      if (utterance) {
        utterance.onstart = null;
        utterance.onend = null;
        utterance.onerror = null;
      }
    };
    setPlaying(true);
    let attempted: string[] = [];
    const voiceKey = (voice: SpeechSynthesisVoice) =>
      voice.voiceURI || `${voice.name}:${voice.lang}`;
    const nextVoice = () => {
      if (attempted.length >= 3) return null;
      try {
        // Never send a private script to a network voice as an automatic recovery.
        return (
          getEnglishVoices(synthesis.getVoices()).find(
            (voice) =>
              voice.localService === true &&
              !attempted.includes(voiceKey(voice)),
          ) ?? null
        );
      } catch {
        return null;
      }
    };
    const say = (
      index: number,
      voice: SpeechSynthesisVoice,
      chunkIndex = 0,
    ) => {
      if (!valid()) return;
      if (!attempted.includes(voiceKey(voice)))
        attempted = [...attempted, voiceKey(voice)];
      try {
        const chunk = chunks[index][chunkIndex];
        const current = new SpeechSynthesisUtterance(chunk);
        utterance = current;
        current.voice = voice;
        current.lang = voice.lang;
        current.rate = slow ? 0.65 : 0.9;
        current.pitch = 1;
        current.volume = 1;
        setVoiceName(voice.name);
        setCurrentIndex(index);
        let settled = false;
        let hasStarted = false;
        const active = () => valid() && !settled && utterance === current;
        const finishAttempt = () => {
          settled = true;
          clearTimeout(timer);
          current.onstart = null;
          current.onend = null;
          current.onerror = null;
        };
        const confirmVoice = () => {
          if (attempted.length > 1)
            setNotice(`原声音暂不可用，本次改用 ${voice.name}。`);
        };
        current.onstart = () => {
          if (!active()) return;
          hasStarted = true;
          confirmVoice();
        };
        current.onend = () => {
          if (!active()) return;
          finishAttempt();
          confirmVoice();
          if (chunkIndex < chunks[index].length - 1) {
            timer = setTimeout(() => say(index, voice, chunkIndex + 1), 100);
            return;
          }
          if (
            mode === "sentence" ||
            (mode === "all" && index === source.length - 1)
          ) {
            stop();
            confirmVoice();
            return;
          }
          timer = setTimeout(
            () => say(mode === "loop" ? startIndex : index + 1, voice),
            mode === "loop" ? 450 : 150,
          );
        };
        current.onerror = (event) => {
          if (!active()) return;
          finishAttempt();
          const failure = scriptPlaybackFailure(event?.error);
          if (failure.canceled) {
            stop();
            setNotice(failure.message);
            return;
          }
          // Do not unexpectedly replay speech that the learner has already heard.
          const alternative =
            !hasStarted && failure.recoverable ? nextVoice() : null;
          if (!alternative) {
            fail(failure.message);
            return;
          }
          setNotice(`原声音暂不可用，正在尝试 ${alternative.name}。`);
          try {
            synthesis.cancel();
          } catch {
            // The failed utterance is already terminal; release our own queue below.
          }
          timer = setTimeout(() => say(index, alternative, chunkIndex), 200);
        };
        // Some engines never fire end/error; always release the active state.
        timer = setTimeout(
          () => {
            if (active()) {
              finishAttempt();
              fail(
                "设备朗读长时间没有响应，请重新点击示范或换一个英语声音。（timeout）",
              );
            }
          },
          Math.max(15_000, chunk.length * (slow ? 220 : 160)),
        );
        if (synthesis.paused) synthesis.resume();
        synthesis.speak(current);
      } catch {
        if (valid())
          fail(
            "设备朗读暂时无法开始，请重新点击示范或换一个英语声音。（start-failed）",
          );
      }
    };
    let started = false;
    const selectVoice = () => {
      if (!valid() || started) return;
      try {
        const voice = selectEnglishVoice(
          synthesis.getVoices(),
          preferredVoiceURI,
        );
        if (!voice) return;
        started = true;
        clearTimeout(timer);
        removeVoices();
        say(startIndex, voice);
      } catch {
        fail("无法读取设备英语音色，请检查系统语音设置。");
      }
    };
    synthesis.addEventListener?.("voiceschanged", selectVoice);
    removeVoices = () =>
      synthesis.removeEventListener?.("voiceschanged", selectVoice);
    timer = setTimeout(() => {
      if (valid() && !started)
        fail(
          "设备尚未提供可用的英语朗读音色，请在系统设置安装 Samantha、Daniel 等英语语音后重试。",
        );
    }, 2000);
    selectVoice();
  };
  const play = (startIndex: number, mode: ScriptPlaybackMode, slow = false) =>
    playSequence(sentences, startIndex, mode, slow);
  const playText = (text: string, slow = false) =>
    playSequence([text], 0, "sentence", slow);
  return {
    play,
    playText,
    stop,
    currentIndex,
    playing,
    error,
    voiceName,
    notice,
  };
}
export default useScriptPlayback;
