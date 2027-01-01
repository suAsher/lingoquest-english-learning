import { useState } from "react";
import { loadProfileDirectoryWithStatus } from "../learning/profiles";
import { createLocalScriptRepository } from "./repository";
import type { ScriptDocument } from "./types";

/** Reading local titles is opt-in. Only a subsequent explicit save contacts the account API. */
export default function GuestScripts({
  saved = [],
  onCopy,
  onOpen,
  disabled,
}: {
  /** What the account holds already, so that nothing is copied twice without asking. */
  saved?: readonly ScriptDocument[];
  onCopy: (item: ScriptDocument) => void;
  onOpen?: (item: ScriptDocument) => void;
  disabled: boolean;
}) {
  const [items, setItems] = useState<
    { profile: string; item: ScriptDocument }[] | null
  >(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [asked, setAsked] = useState<{
    item: ScriptDocument;
    known: ScriptDocument;
  } | null>(null);
  const choose = (item: ScriptDocument) => {
    const known =
      saved.find(({ text }) => text === item.text) ??
      saved.find(({ title }) => title === item.title);
    if (known && onOpen) return setAsked({ item, known });
    onCopy(item);
  };
  const find = async () => {
    setLoading(true);
    setError("");
    try {
      const directory = loadProfileDirectoryWithStatus();
      const rows = await Promise.all(
        directory.profiles.map(async (profile) => {
          try {
            return (await createLocalScriptRepository(profile.id).list()).map(
              (item) => ({ profile: profile.name, item }),
            );
          } catch {
            setError("部分游客讲稿无法读取，原稿仍保留在本机。");
            return [];
          }
        }),
      );
      setItems(rows.flat());
    } catch {
      setError("无法读取本机游客档案。");
    } finally {
      setLoading(false);
    }
  };
  return (
    <details className="guest-scripts">
      <summary>从本机游客档案复制讲稿</summary>
      <p className="script-note">
        只选择自己的讲稿。先打开副本，点击「保存讲稿」才把文字和练习记录加入当前账号。原稿、草稿和录音留在本机。
      </p>
      {!items ? (
        <button disabled={loading || disabled} onClick={() => void find()}>
          查看本机游客讲稿
        </button>
      ) : items.length ? (
        items.map(({ profile, item }) => (
          <button
            key={item.id}
            disabled={disabled}
            onClick={() => choose(item)}
          >
            预览副本 · {profile} / {item.title}
          </button>
        ))
      ) : (
        <p>未找到已保存的游客讲稿。</p>
      )}
      {asked && (
        <div className="script-note" role="group" aria-label="已经复制过">
          <p>
            {asked.known.text === asked.item.text
              ? "这篇已经在账号里了。"
              : "账号里有一篇同名的，内容不一样，可能是复制后改过。"}
          </p>
          <button onClick={() => onOpen!(asked.known)}>打开账号里的那篇</button>
          <button
            onClick={() => {
              setAsked(null);
              onCopy(asked.item);
            }}
          >
            另存为一份副本
          </button>
          <button onClick={() => setAsked(null)}>取消</button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
