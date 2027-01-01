import GuestScripts from "./GuestScripts";
import { scenes } from "../study/starter";
import { emptyStudy } from "./model";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Download,
  FileText,
  Plus,
  Upload,
  RefreshCw,
} from "lucide-react";
import type { ApiCall } from "../account/api";
import { countWords, hasPiece, scriptSentences } from "./model";
import { downloadScript } from "./studio-drafts";
import { useScriptStudio } from "./useScriptStudio";
import ScriptTraining from "./ScriptTraining";
import type { ScriptInput } from "./types";
import "./studio.css";

const marked = (
  { text, study }: ScriptInput,
  kind: "sentenceChecks" | "focusSentences",
) => scriptSentences(text).filter((item) => hasPiece(study[kind], item)).length;

export default function ScriptStudio({
  profileId,
  initialScene,
  initialText,
  api,
  suspended = false,
  notify,
}: {
  profileId: string;
  initialScene?: string;
  /** The learner's own words. Without them the scene's sample opens. */
  initialText?: string;
  api?: ApiCall;
  suspended?: boolean;
  notify: (message: string) => void;
}) {
  const studio = useScriptStudio(profileId, api);
  const started = useRef(false);
  useEffect(() => {
    const scene = scenes.find((s) => s.id === initialScene);
    if (
      scene &&
      !started.current &&
      studio.available &&
      !studio.loading &&
      !suspended
    ) {
      started.current = true;
      studio.importInput({
        text: initialText || scene.text,
        title: scene.title,
        study: emptyStudy(),
      });
    }
  }, [initialScene, initialText, studio, suspended]);
  const [deleting, setDeleting] = useState(false),
    [draftDelete, setDraftDelete] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const input = studio.input;
  const exportInput = () => {
    if (input) {
      try {
        downloadScript(input, input.title || "未保存草稿");
        notify("已生成讲稿下载；请确认设备已保存文件。");
      } catch {
        studio.setError("暂时无法下载，请复制原稿到安全的位置。");
      }
    }
  };
  const importFile = async (selected: File | undefined) => {
    if (!selected) return;
    try {
      if (selected.size > 150000)
        throw new Error("讲稿文件过大，请导入本应用导出的单篇 JSON。");
      const data = JSON.parse(await selected.text());
      if (data?.format !== "lingoquest-personal-script" || data?.version !== 1)
        throw new Error(
          "这不是有效的单篇讲稿文件。普通学习备份请到“我的”导入。",
        );
      studio.importInput(data.script);
    } catch (e) {
      studio.setError(e instanceof Error ? e.message : "讲稿文件无法读取。");
    } finally {
      if (file.current) file.current.value = "";
    }
  };
  return (
    <div className="script-studio" aria-label="我的讲稿工作室">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <FileText size={15} /> YOUR WORDS, YOUR VOICE
          </span>
          <h1>我的讲稿</h1>
          <p>把真正要说的话，练到可以完整说出来。</p>
        </div>
      </div>
      <p className="script-storage-note">
        {studio.cloud
          ? "讲稿与训练记录保存到当前账号，登录后可跨设备继续。"
          : "当前是游客本机档案，讲稿只保存在此浏览器；换设备前请导出。"}{" "}
        普通录音回听仅保存在本机；跟读校验须先同意将本次录音与目标文字发送给语音评测服务。
      </p>
      {(studio.error || studio.draftError) && (
        <div className="script-error" role="alert">
          {studio.error && <p>{studio.error}</p>}
          {studio.draftError && <p>{studio.draftError}</p>}
          {studio.work && (
            <div className="script-actions">
              <button onClick={exportInput}>导出未保存草稿</button>
              {studio.draftError && (
                <button onClick={studio.acknowledgeCopy}>
                  我已另存副本，允许离开
                </button>
              )}
              <button disabled={studio.busy} onClick={() => void studio.save()}>
                重试保存
              </button>
              <button
                disabled={studio.busy}
                onClick={() => void studio.save(undefined, true)}
              >
                另存为新讲稿
              </button>
              <button disabled={studio.busy} onClick={studio.back}>
                保留草稿并查看已保存版本
              </button>
            </div>
          )}
        </div>
      )}
      {!studio.available ? null : studio.editing && input ? (
        <section className="script-editor" aria-label="编辑讲稿">
          <button
            className="text-button"
            disabled={studio.busy}
            onClick={studio.back}
          >
            <ArrowLeft size={16} />
            返回讲稿列表
          </button>
          <h2>{studio.selected ? "编辑原稿" : "准备一篇自己的讲稿"}</h2>
          <p>粘贴你的英文原文。不会自动改写；正文修改后，原练习记录会重置。</p>
          <label htmlFor="script-title">讲稿标题</label>
          <input
            id="script-title"
            value={input.title}
            maxLength={100}
            disabled={studio.busy}
            onChange={(e) => studio.change("title", e.target.value)}
            placeholder="例如：入职自我介绍"
          />
          <label htmlFor="script-text">英文原稿</label>
          <textarea
            id="script-text"
            value={input.text}
            maxLength={10000}
            disabled={studio.busy}
            onChange={(e) => studio.change("text", e.target.value)}
            placeholder="Hi everyone, good morning!"
            lang="en"
            spellCheck
          />
          <p className="script-note">
            {input.text.length} / 10000 字符 · {countWords(input.text)} / 1500
            词 · 最多 200 句
          </p>
          <div className="script-actions">
            <button
              className="primary-button"
              disabled={
                studio.busy ||
                !input.title.trim() ||
                !input.text.trim() ||
                suspended
              }
              onClick={() => void studio.save()}
            >
              {studio.busy ? "正在保存讲稿…" : "保存讲稿"}
            </button>
            <button className="secondary-button" onClick={exportInput}>
              <Download size={16} />
              导出未保存草稿
            </button>
          </div>
          <p role="status" className="script-note">
            {studio.draftError
              ? "草稿未安全保存，请先导出。"
              : "尚未保存为正式讲稿，恢复草稿已留在此浏览器。"}
          </p>
        </section>
      ) : studio.selected && input ? (
        <>
          <div className="script-actions script-detail-actions">
            <button
              className="text-button"
              disabled={studio.busy}
              onClick={studio.back}
            >
              <ArrowLeft size={16} />
              返回讲稿列表
            </button>
            <button
              disabled={studio.busy}
              onClick={() => {
                setDeleting(false);
                studio.edit();
              }}
            >
              编辑原稿
            </button>
            <button onClick={exportInput}>
              <Download size={15} />
              导出讲稿
            </button>
            <button disabled={studio.busy} onClick={() => setDeleting(true)}>
              删除讲稿
            </button>
          </div>
          <div className="script-title">
            <h2>{input.title}</h2>
            <p>
              {scriptSentences(input.text).length} 句 · {countWords(input.text)}{" "}
              词 · 已自查 {marked(input, "sentenceChecks")} 句
            </p>
            <span role="status">
              {studio.busy
                ? "正在保存练习…"
                : studio.work
                  ? "练习记录待保存"
                  : "讲稿已保存"}
            </span>
          </div>
          {deleting && (
            <section className="script-confirm" aria-label="删除讲稿确认">
              <p>删除这篇讲稿和训练记录？已保存的本机录音仍可在“我的”管理。</p>
              <button
                disabled={studio.busy}
                onClick={() =>
                  void studio.remove().then(() => setDeleting(false))
                }
              >
                确认删除讲稿
              </button>
              <button onClick={() => setDeleting(false)}>取消删除</button>
            </section>
          )}
          <ScriptTraining
            key={`${profileId}:${studio.selected.id}:${input.text}`}
            input={input}
            id={studio.selected.id}
            profileId={profileId}
            api={api}
            busy={studio.busy}
            suspended={suspended}
            onSave={studio.save}
            notify={notify}
          />
        </>
      ) : (
        <>
          <div className="script-actions">
            <button
              className="primary-button"
              disabled={studio.loading || suspended}
              onClick={studio.newScript}
            >
              <Plus size={18} />
              新建讲稿
            </button>
            <button
              className="secondary-button"
              disabled={studio.loading || suspended}
              onClick={() => file.current?.click()}
            >
              <Upload size={17} />
              导入讲稿文件
            </button>
            <button
              className="secondary-button"
              disabled={studio.loading}
              onClick={() => void studio.load()}
            >
              <RefreshCw size={17} />
              刷新讲稿
            </button>
          </div>
          {studio.cloud && (
            <GuestScripts
              disabled={studio.loading || studio.busy || suspended}
              saved={studio.items}
              onOpen={(item) => studio.open(item)}
              onCopy={studio.importInput}
            />
          )}
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="导入讲稿 JSON"
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
          {studio.drafts.length > 0 && (
            <section className="script-drafts">
              <h2>有未保存的草稿</h2>
              <p>
                只在当前档案可见。先恢复核对，再保存；旧版本冲突时可以另存一篇。
              </p>
              {studio.drafts.map((draft) => (
                <article key={draft.key}>
                  <button
                    onClick={() => studio.recover(draft)}
                    aria-label={`恢复草稿：${draft.input.title || "未命名讲稿"}`}
                  >
                    <strong>{draft.input.title || "未命名讲稿"}</strong>
                    <span>
                      恢复草稿 ·{" "}
                      {new Date(draft.savedAt).toLocaleString("zh-CN")}
                    </span>
                  </button>
                  {draftDelete === draft.key ? (
                    <>
                      <button
                        onClick={() => {
                          studio.discardDraft(draft.key);
                          setDraftDelete(null);
                        }}
                      >
                        确认丢弃草稿
                      </button>
                      <button onClick={() => setDraftDelete(null)}>保留</button>
                    </>
                  ) : (
                    <button onClick={() => setDraftDelete(draft.key)}>
                      丢弃草稿
                    </button>
                  )}
                </article>
              ))}
            </section>
          )}
          {studio.loading ? (
            <p role="status">正在读取讲稿…</p>
          ) : studio.items.length === 0 ? (
            <section className="script-empty">
              <BookOpen size={38} />
              <h2>从你真正需要说的第一段开始</h2>
              <p>自我介绍、工作汇报、面试回答，都可以成为自己的练习。</p>
              <ol>
                <li>粘贴原稿，保存到自己的讲稿库</li>
                <li>逐句听、慢慢跟读，重练卡住的地方</li>
                <li>完整录下来，再回听和核对</li>
              </ol>
            </section>
          ) : (
            <div className="script-library">
              {studio.items.map((item) => (
                <button
                  className="script-library-item"
                  key={item.id}
                  aria-label={`打开讲稿：${item.title}`}
                  onClick={() => studio.open(item)}
                >
                  <FileText size={23} />
                  <div>
                    <h2>{item.title}</h2>
                    <p lang="en">{item.text.slice(0, 140)}</p>
                    <span>
                      {scriptSentences(item.text).length} 句 · 自查{" "}
                      {marked(item, "sentenceChecks")} 句 ·{" "}
                      {marked(item, "focusSentences")} 句待重练
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
          <p className="script-note">
            每个档案最多 20
            篇。讲稿独立导出，不包含在旧版学习备份中。文字核对帮助发现疑似遗漏，不提供发音评分。
          </p>
        </>
      )}
    </div>
  );
}
