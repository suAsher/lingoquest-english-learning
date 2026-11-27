import { useEffect, useRef, useState } from "react";
import { Headphones, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import type { ShortClip } from "../experience/types";
import { speak } from "./ui";
export default function ClipPlayer({
  clip,
  active,
  muted,
  speed,
  captions,
  onMute,
  onCaption,
  onSpeed,
  notify,
  onEnded,
  pauseRequest = 0,
}: {
  clip: ShortClip;
  active: boolean;
  muted: boolean;
  speed: number;
  captions: "both" | "en" | "off";
  onMute: () => void;
  onCaption: () => void;
  onSpeed: () => void;
  notify: (message: string) => void;
  onEnded: () => void;
  pauseRequest?: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0),
    [paused, setPaused] = useState(true),
    [failed, setFailed] = useState(false);
  const [transcript, setTranscript] = useState(false);
  const scene =
    clip.scenes.find((s) => time >= s.start && time < s.end) ??
    clip.scenes[clip.scenes.length - 1];
  const [soundBlocked, setSoundBlocked] = useState(false);
  const generation = useRef(0);
  const ended = useRef(false);
  const failedRef = useRef(false);
  failedRef.current = failed;
  const signalFailure = () => {
    setFailed(true);
    setPaused(true);
  };
  const applySpeed = (node: HTMLVideoElement) => {
    node.defaultPlaybackRate = speed;
    node.playbackRate = speed;
  };
  const playNow = (
    node: HTMLVideoElement,
    desiredMuted: boolean,
    token = generation.current,
  ) => {
    node.muted = desiredMuted;
    let request: Promise<void> | undefined;
    try {
      request = node.play();
    } catch {
      signalFailure();
      return;
    }
    request
      ?.then(() => {
        if (token !== generation.current) return;
        setSoundBlocked(false);
        setPaused(false);
      })
      .catch(async (error: unknown) => {
        if (token !== generation.current) return;
        if (
          error &&
          typeof error === "object" &&
          "name" in error &&
          error.name === "NotAllowedError"
        ) {
          setPaused(true);
          if (!desiredMuted) {
            node.muted = true;
            setSoundBlocked(true);
            try {
              await node.play();
              if (token === generation.current) setPaused(false);
            } catch {
              /* User can start playback explicitly, including low-power mode. */
            }
          }
        } else if (
          !(
            error &&
            typeof error === "object" &&
            "name" in error &&
            error.name === "AbortError"
          )
        )
          signalFailure();
      });
  };
  useEffect(() => {
    const node = video.current;
    const token = ++generation.current;
    setTime(0);
    setTranscript(false);
    setFailed(false);
    failedRef.current = false;
    ended.current = false;
    setSoundBlocked(false);
    if (node && active && !document.hidden) playNow(node, muted, token);
    else node?.pause();
    return () => {
      generation.current += 1;
      node?.pause();
    };
  }, [clip.id, active]);
  useEffect(() => {
    if (video.current) video.current.muted = muted || soundBlocked;
  }, [muted, soundBlocked]);
  useEffect(() => {
    if (!pauseRequest) return;
    generation.current += 1;
    video.current?.pause();
    setPaused(true);
  }, [pauseRequest]);
  useEffect(() => {
    const node = video.current;
    const pause = () => {
      generation.current += 1;
      node?.pause();
      setPaused(true);
    };
    const hidden = () => {
      if (document.hidden) pause();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", pause);
    };
  }, []);
  useEffect(() => {
    if (video.current) applySpeed(video.current);
  }, [speed, clip.id]);
  const toggle = () => {
    const node = video.current;
    if (!node || failed || !active) return;
    if (!node.paused) node.pause();
    else {
      if (node.ended) node.currentTime = 0;
      playNow(node, muted);
    }
  };
  const soundClick = () => {
    const node = video.current;
    if (!node || !active) return;
    if (muted || soundBlocked) {
      // Keep this play() in the click stack; Safari grants permission per element.
      setSoundBlocked(false);
      playNow(node, false);
      if (muted) onMute();
    } else {
      node.muted = true;
      onMute();
    }
  };

  return (
    <article
      className={`short-video ${failed ? "media-failed" : ""}`}
      aria-label={clip.title}
      style={{ background: clip.color }}
    >
      <video
        ref={video}
        src={clip.videoSrc}
        poster={clip.posterSrc}
        muted={muted || soundBlocked}
        playsInline
        preload={active ? "auto" : "none"}
        onLoadedMetadata={(event) => applySpeed(event.currentTarget)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => {
          ended.current = false;
          setPaused(false);
        }}
        onPause={() => setPaused(true)}
        onError={signalFailure}
        onEnded={(event) => {
          const source = event.currentTarget.currentSrc;
          if (
            source &&
            new URL(source, location.href).pathname !== clip.videoSrc
          )
            return;
          if (
            !failedRef.current &&
            active &&
            !document.hidden &&
            !ended.current
          ) {
            ended.current = true;
            setPaused(true);
            onEnded();
          }
        }}
        aria-label={`${clip.title}，英语情景短片`}
      />
      <div className="short-vignette" />
      {soundBlocked && (
        <button className="autoplay-sound-gate" onClick={soundClick}>
          点击开启声音
        </button>
      )}
      <div className="short-top">
        <span className="short-channel">
          LQ<span>originals</span>
        </span>
        <span className="clip-level">{clip.level} · 日常交流</span>
      </div>
      <button
        className="video-toggle"
        aria-label={paused ? "播放短片" : "暂停短片"}
        onClick={toggle}
      >
        {(paused || failed) && (
          <span>
            {failed ? (
              <Headphones size={30} />
            ) : (
              <Play size={32} fill="currentColor" />
            )}
          </span>
        )}
      </button>
      {failed && (
        <div className="media-fallback">
          <strong>短片暂时没能加载</strong>
          <p>先读一读，也能学会这一句。</p>
          <button
            onClick={() => {
              setFailed(false);
              video.current?.load();
            }}
          >
            重新加载
          </button>
          <button onClick={() => speak(scene.en, notify)}>听设备朗读</button>
        </div>
      )}
      <div className="short-captions" aria-live="off">
        <span className="short-location">
          {clip.emoji} {clip.title}
        </span>
        {captions !== "off" && <p className="caption-en">{scene.en}</p>}
        {captions === "both" && <p className="caption-zh">{scene.zh}</p>}
      </div>
      <div className="video-tool-row">
        <button
          aria-label={muted || soundBlocked ? "打开短片声音" : "关闭短片声音"}
          onClick={soundClick}
        >
          {muted || soundBlocked ? (
            <VolumeX size={18} />
          ) : (
            <Volume2 size={18} />
          )}
          <span>
            {soundBlocked ? "需要点按开启" : muted ? "声音已关" : "声音已开"}
          </span>
        </button>
        <button aria-label="切换短片字幕" onClick={onCaption}>
          {captions === "both" ? "双语" : captions === "en" ? "英文" : "无字幕"}
        </button>
        <button aria-label="切换短片速度" onClick={onSpeed}>
          {speed === 1 ? "1×" : "0.75×"}
        </button>
        <button
          aria-label="重播短片"
          onClick={() => {
            if (video.current) {
              video.current.currentTime = 0;
              playNow(video.current, muted);
            }
          }}
        >
          <RotateCcw size={15} />
        </button>
      </div>
      <div className="video-progress">
        <i
          style={{ width: `${Math.min(100, (time / clip.seconds) * 100)}%` }}
        />
      </div>
      <button
        className="transcript-toggle"
        aria-expanded={transcript}
        onClick={() => setTranscript(!transcript)}
      >
        {transcript ? "收起完整原句" : "查看完整原句"}
      </button>
      {transcript && (
        <div className="clip-transcript">
          <button
            aria-label="关闭短片原句"
            onClick={() => setTranscript(false)}
          >
            ×
          </button>
          {clip.scenes.map((s) => (
            <p key={s.start}>
              <strong>{s.en}</strong>
              <span>{s.zh}</span>
            </p>
          ))}
        </div>
      )}
    </article>
  );
}
