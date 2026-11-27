import { useCallback, useEffect, useState } from "react";
import { getEnglishVoices, selectEnglishVoice } from "../speech/voices";

const preferenceKey = "lingoquest-script-voice-uri";
function readPreference(): string {
  try {
    const value = localStorage.getItem(preferenceKey) ?? "";
    return value.length <= 1024 ? value : "";
  } catch {
    return "";
  }
}

/** A device setting only: no account identifier or script text is stored. */
export function useScriptVoices() {
  const [preferredVoiceURI, setPreferred] = useState(readPreference);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [listError, setListError] = useState("");
  const [preferenceNotice, setPreferenceNotice] = useState("");
  useEffect(() => {
    const synthesis = window.speechSynthesis;
    if (!synthesis) return;
    const refresh = () => {
      try {
        setVoices(getEnglishVoices(synthesis.getVoices()));
        setListError("");
      } catch {
        setVoices([]);
        setListError("暂时无法读取设备音色，请检查系统英语语音设置。");
      }
    };
    synthesis.addEventListener?.("voiceschanged", refresh);
    refresh();
    return () => synthesis.removeEventListener?.("voiceschanged", refresh);
  }, []);
  const chooseVoice = useCallback(
    (value: string) => {
      if (value && !voices.some((voice) => voice.voiceURI === value)) return;
      setPreferred(value);
      try {
        if (value) localStorage.setItem(preferenceKey, value);
        else localStorage.removeItem(preferenceKey);
        setPreferenceNotice("");
      } catch {
        setPreferenceNotice("音色已用于本次练习，浏览器未允许保存这个设置。");
      }
    },
    [voices],
  );
  const selectedVoice = selectEnglishVoice(voices, preferredVoiceURI);
  const unavailablePreference =
    Boolean(preferredVoiceURI) &&
    voices.length > 0 &&
    !voices.some((voice) => voice.voiceURI === preferredVoiceURI);
  return {
    voices,
    preferredVoiceURI,
    selectedVoice,
    unavailablePreference,
    chooseVoice,
    notice: listError || preferenceNotice,
  };
}
