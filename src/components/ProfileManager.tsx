import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, HardDrive, UserPlus, Users } from "lucide-react";
import { Dialog } from "./ui";

export interface ProfileSummary {
  id: string;
  name: string;
  xp: number;
  readError: string | null;
}

export interface ProfileManagerProps {
  currentId: string;
  profiles: ProfileSummary[];
  error: string | null;
  onSelect: (id: string) => Promise<boolean>;
  onCreate: (name: string) => Promise<boolean>;
  onClose: () => void;
}

const SWITCH_FAILED =
  "暂时未能切换。请先重试保存；若仍失败，请确认备份已下载后重新打开应用。";
const CREATE_FAILED =
  "暂时未能创建档案。你的输入已保留，请检查存储权限后重试。";

export default function ProfileManager({
  currentId,
  profiles,
  error,
  onSelect,
  onCreate,
  onClose,
}: ProfileManagerProps) {
  const [name, setName] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const full = profiles.length >= 8;
  const canCreate = !full && !error && !busy;

  const perform = async (action: () => Promise<boolean>, failure: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      if (!(await action())) setFeedback(failure);
    } catch {
      setFeedback(failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!canCreate) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 24) {
      setFeedback("请填写 1–24 个字符的称呼。");
      return;
    }
    void perform(() => onCreate(trimmed), CREATE_FAILED);
  };

  const close = () => {
    if (!running.current) onClose();
  };

  return (
    <Dialog
      title="本机学习档案"
      onClose={close}
      closeLabel="关闭档案管理"
      closeDisabled={busy}
    >
      <div className="profile-manager" aria-busy={busy}>
        <div className="profile-manager-symbol" aria-hidden="true">
          <Users size={26} strokeWidth={1.7} />
        </div>
        <div className="profile-manager-eyebrow">
          A LITTLE SPACE OF YOUR OWN
        </div>
        <h2>每个人，都有自己的旅程。</h2>
        <p className="profile-manager-intro">
          在这台设备上，为自己或家人保留独立的课程、收藏和学习进度。
        </p>

        {error && (
          <p className="profile-manager-alert" role="alert">
            {error}
          </p>
        )}

        <section className="profile-manager-list" aria-label="学习档案列表">
          <div className="profile-manager-list-heading">
            <span>选择这次的学习者</span>
            <span>{profiles.length} / 8</span>
          </div>
          {profiles.map((profile) => {
            const current = profile.id === currentId;
            return (
              <div className="profile-manager-entry" key={profile.id}>
                <button
                  className={`profile-manager-card ${current ? "is-current" : ""}`}
                  type="button"
                  aria-label={`切换到${profile.name}`}
                  aria-pressed={current}
                  disabled={current || busy || Boolean(profile.readError)}
                  onClick={() =>
                    void perform(() => onSelect(profile.id), SWITCH_FAILED)
                  }
                >
                  <span className="profile-manager-avatar" aria-hidden="true">
                    {Array.from(profile.name)[0] ?? "旅"}
                  </span>
                  <span className="profile-manager-person">
                    <strong>{profile.name}</strong>
                    <small>
                      {profile.id === "default" ? "原来的学习记录 · " : ""}
                      {profile.xp} XP
                    </small>
                  </span>
                  <span className="profile-manager-card-action">
                    {current ? (
                      <>
                        <Check size={14} /> 正在使用
                      </>
                    ) : profile.readError ? (
                      "暂不可用"
                    ) : (
                      <ArrowRight size={17} aria-hidden="true" />
                    )}
                  </span>
                </button>
                {profile.readError && (
                  <p className="profile-manager-record-error">
                    {profile.readError}
                  </p>
                )}
              </div>
            );
          })}
        </section>

        <form className="profile-manager-create" onSubmit={create}>
          <label htmlFor="new-profile-name">
            <UserPlus size={16} /> 新档案的称呼
          </label>
          <p>从零开始一段旅程，已有档案的进度会保留。</p>
          <div className="profile-manager-form-row">
            <input
              id="new-profile-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={24}
              disabled={busy || full || Boolean(error)}
              placeholder="例如：小月"
              autoComplete="off"
            />
            <button
              className="primary-button"
              type="submit"
              disabled={!canCreate}
            >
              创建并开始 <ArrowRight size={15} />
            </button>
          </div>
          {full && (
            <p className="profile-manager-limit">
              这台设备最多保留 8 个学习档案。
            </p>
          )}
        </form>

        {feedback && (
          <p className="profile-manager-alert" role="alert">
            {feedback}
          </p>
        )}
        {busy && (
          <p className="profile-manager-working" role="status">
            正在准备学习档案，请稍候…
          </p>
        )}

        <div className="profile-manager-local-note">
          <HardDrive size={18} aria-hidden="true" />
          <p>
            本机档案不是带密码的账户，共用设备的人可以打开其他档案。
            记录不会自动同步到其他设备，换设备前请在“我的 → 历史学习与设置”导出备份，或登录账号自动同步。
          </p>
        </div>
        <button
          type="button"
          className="text-button profile-manager-return"
          onClick={close}
          disabled={busy}
        >
          返回学习
        </button>
      </div>
    </Dialog>
  );
}
