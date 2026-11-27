import { selectEnglishVoice } from "../speech/voices";
import { useEffect, useRef, type ReactNode } from "react";
import { X, ArrowRight } from "lucide-react";

export function Dialog({
  children,
  onClose,
  title,
  wide = false,
  closeLabel = "退出练习",
  closeDisabled = false,
}: {
  children: ReactNode;
  onClose: () => void;
  title: string;
  wide?: boolean;
  closeLabel?: string;
  closeDisabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className={`dialog ${wide ? "dialog-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key !== "Tab") return;
          const items = ref.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input, select, textarea, a[href], [tabindex="0"]',
          );
          if (!items?.length) return;
          const first = items[0],
            last = items[items.length - 1];
          if (
            e.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === ref.current)
          ) {
            e.preventDefault();
            last.focus();
          } else if (
            !e.shiftKey &&
            (document.activeElement === last ||
              document.activeElement === ref.current)
          ) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <button
          className="icon-button dialog-close"
          aria-label={closeLabel}
          disabled={closeDisabled}
          onClick={onClose}
        >
          <X size={20} />
        </button>
        {children}
      </div>
    </div>
  );
}

export function Ring({
  value,
  max,
  children,
  size = 98,
}: {
  value: number;
  max: number;
  children: ReactNode;
  size?: number;
}) {
  const percent = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div className="progress-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke="#E9EEE6"
          strokeWidth="7"
        />
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke="#54846C"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${percent * 2.702} 270.2`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div>{children}</div>
    </div>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
  onAction,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && (
        <button className="text-button" onClick={onAction}>
          {action}
          <ArrowRight size={15} />
        </button>
      )}
    </div>
  );
}

export function speak(
  text: string,
  notify: (message: string) => void,
  slow = false,
) {
  const synthesis = window.speechSynthesis;
  if (!synthesis || typeof SpeechSynthesisUtterance === "undefined") {
    notify("这个设备暂不支持朗读，你仍然可以阅读和练习句子。");
    return;
  }
  try {
    synthesis.cancel();
    const voice = selectEnglishVoice(synthesis.getVoices());
    if (!voice) {
      notify("未找到可用的英语朗读音色，请在系统语音设置安装英语声音后重试。");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice.lang;
    utterance.rate = slow ? 0.65 : 0.85;
    utterance.voice = voice;
    utterance.onerror = (e) => {
      if (e.error !== "interrupted" && e.error !== "canceled")
        notify("朗读未能播放，请检查设备的英语语音与声音设置。");
    };
    synthesis.speak(utterance);
  } catch {
    notify("设备朗读暂时不可用，请检查英语音色与声音设置。");
  }
}
