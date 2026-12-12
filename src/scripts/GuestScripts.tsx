import { useState } from "react";
import { loadProfileDirectoryWithStatus } from "../learning/profiles";
import { createLocalScriptRepository } from "./repository";
import type { ScriptDocument } from "./types";

/** Reading local titles is opt-in. Only a subsequent explicit save contacts the account API. */
export default function GuestScripts({
  onCopy,
  disabled,
}: {
  onCopy: (item: ScriptDocument) => void;
  disabled: boolean;
}) {
  const [items, setItems] = useState<
    { profile: string; item: ScriptDocument }[] | null
  >(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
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
            onClick={() => onCopy(item)}
          >
            预览副本 · {profile} / {item.title}
          </button>
        ))
      ) : (
        <p>未找到已保存的游客讲稿。</p>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
