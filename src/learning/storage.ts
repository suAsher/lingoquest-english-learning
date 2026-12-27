import { createInitialProgress } from "./engine";
import { parseProgressData } from "./validation";
import type { Progress } from "./types";

export const DEFAULT_PROFILE_ID = "default";
/** UTF-8 bytes, shared by persisted JSON and user-exported/imported files. */
export const MAX_PROGRESS_BYTES = 8_000_000;
const PROFILE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const STORAGE_KEY = "lingoquest.progress.v12";
export const PREVIOUS_V11_STORAGE_KEY = "lingoquest.progress.v11";
export const PREVIOUS_V10_STORAGE_KEY = "lingoquest.progress.v10";
export const PREVIOUS_V9_STORAGE_KEY = "lingoquest.progress.v9";
export const PREVIOUS_V8_STORAGE_KEY = "lingoquest.progress.v8";
export const PREVIOUS_V7_STORAGE_KEY = "lingoquest.progress.v7";
export const PREVIOUS_V6_STORAGE_KEY = "lingoquest.progress.v6";
export const PREVIOUS_STORAGE_KEY = "lingoquest.progress.v5";
export const PREVIOUS_V4_STORAGE_KEY = "lingoquest.progress.v4";
export const PREVIOUS_V3_STORAGE_KEY = "lingoquest.progress.v3";
export const PREVIOUS_V2_STORAGE_KEY = "lingoquest.progress.v2";
export const LEGACY_STORAGE_KEY = "lingoquest.progress.v1";
const INVALID = "学习存档格式无效，请选择从本应用导出的 JSON 文件。";
const SAVE_FAILED =
  "暂时无法保存学习记录，请检查浏览器存储权限或导出备份，关闭页面可能丢失本次进度。";

export class SaveConflictError extends Error {
  constructor() {
    super("另一个窗口已更新学习记录。请刷新页面后重试，避免覆盖最新进度。");
    this.name = "SaveConflictError";
  }
}

function assertProgressSize(json: string): void {
  if (
    json.length > MAX_PROGRESS_BYTES ||
    new TextEncoder().encode(json).byteLength > MAX_PROGRESS_BYTES
  )
    throw new Error(
      `存档文件过大，请选择不超过 ${MAX_PROGRESS_BYTES / 1_000_000} MB 的有效学习存档。`,
    );
}

export function parseProgress(json: string): Progress {
  assertProgressSize(json);
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(INVALID);
  }
  const normalized = parseProgressData(data);
  // Legacy migrations add fields, so the normalized save must fit the same budget.
  assertProgressSize(JSON.stringify(normalized));
  return normalized;
}

/**
 * Optional fields newer than 0.30 that this version reads. Uploads name them, so that the server
 * can tell "removed" from "not known to an older app" and keep the latter.
 */
export const KNOWN_FIELDS = [
  "evidence",
  "bookMore",
  "challenge",
  "route",
  "focus",
  "month",
  // The series and texts whose ids start with "school-", added in 0.39.
  "school",
];

/** A saved profile and its backup use the exact same validated compact format. */
export function serializeProgress(progress: Progress): string {
  const normalized = parseProgress(JSON.stringify(progress));
  return JSON.stringify(normalized);
}

export function getProfileStorageKey(profileId = DEFAULT_PROFILE_ID): string {
  if (profileId === DEFAULT_PROFILE_ID) return STORAGE_KEY;
  if (
    !PROFILE_ID.test(profileId) &&
    !(profileId.startsWith("account-") && PROFILE_ID.test(profileId.slice(8)))
  )
    throw new Error("学习档案标识无效。");
  return `lingoquest.profile.${profileId}.progress.v12`;
}

export function getPreviousProfileStorageKey(
  profileId = DEFAULT_PROFILE_ID,
): string {
  getProfileStorageKey(profileId);
  return profileId === DEFAULT_PROFILE_ID
    ? PREVIOUS_V11_STORAGE_KEY
    : `lingoquest.profile.${profileId}.progress.v11`;
}

/** Old sources are read in priority order and are never overwritten by this version. */
export function getLegacyProfileStorageKeys(
  profileId = DEFAULT_PROFILE_ID,
): string[] {
  const previous = getPreviousProfileStorageKey(profileId);
  return profileId === DEFAULT_PROFILE_ID
    ? [
        previous,
        PREVIOUS_V10_STORAGE_KEY,
        PREVIOUS_V9_STORAGE_KEY,
        PREVIOUS_V8_STORAGE_KEY,
        PREVIOUS_V7_STORAGE_KEY,
        PREVIOUS_V6_STORAGE_KEY,
        PREVIOUS_STORAGE_KEY,
        PREVIOUS_V4_STORAGE_KEY,
        PREVIOUS_V3_STORAGE_KEY,
        PREVIOUS_V2_STORAGE_KEY,
        LEGACY_STORAGE_KEY,
      ]
    : [
        previous,
        `lingoquest.profile.${profileId}.progress.v10`,
        `lingoquest.profile.${profileId}.progress.v9`,
        `lingoquest.profile.${profileId}.progress.v8`,
        `lingoquest.profile.${profileId}.progress.v7`,
        `lingoquest.profile.${profileId}.progress.v6`,
        `lingoquest.profile.${profileId}.progress.v5`,
        `lingoquest.profile.${profileId}.progress.v4`,
        `lingoquest.profile.${profileId}.progress.v3`,
        `lingoquest.profile.${profileId}.progress.v2`,
      ];
}

export function getProfileLockName(profileId = DEFAULT_PROFILE_ID): string {
  getProfileStorageKey(profileId);
  return profileId === DEFAULT_PROFILE_ID
    ? "lingoquest-progress"
    : `lingoquest-progress:${profileId}`;
}

export function isProfileProgressEvent(
  key: string | null,
  profileId = DEFAULT_PROFILE_ID,
): boolean {
  const storageKey = getProfileStorageKey(profileId);
  return (
    key === null ||
    key === storageKey ||
    (key !== null && getLegacyProfileStorageKeys(profileId).includes(key))
  );
}

function readEffectiveSave(profileId: string): string | null {
  const keys = [
    getProfileStorageKey(profileId),
    ...getLegacyProfileStorageKeys(profileId),
  ];
  for (const key of keys) {
    const raw = localStorage.getItem(key);
    if (raw !== null) return raw;
  }
  return null;
}

export function loadProgressWithStatus(profileId = DEFAULT_PROFILE_ID): {
  progress: Progress;
  error: string | null;
} {
  try {
    const raw = readEffectiveSave(profileId);
    if (raw === null && profileId !== DEFAULT_PROFILE_ID)
      throw new Error("档案数据缺失。");
    return {
      progress: raw === null ? createInitialProgress() : parseProgress(raw),
      error: null,
    };
  } catch {
    return {
      progress: createInitialProgress(),
      error:
        profileId === DEFAULT_PROFILE_ID
          ? "无法读取本地学习记录。原存档未被修改；你可以导入备份，或继续学习后保存新进度。"
          : "无法读取这个学习档案。原数据未被修改，请保留备份并使用其他档案。",
    };
  }
}

export function loadProgress(profileId = DEFAULT_PROFILE_ID): Progress {
  return loadProgressWithStatus(profileId).progress;
}

export function saveProgress(
  progress: Progress,
  expected?: Progress,
  profileId = DEFAULT_PROFILE_ID,
): void {
  const key = getProfileStorageKey(profileId);
  const serialized = serializeProgress(progress);
  if (profileId !== DEFAULT_PROFILE_ID) {
    try {
      const raw = readEffectiveSave(profileId);
      if (raw === null) throw new Error("missing");
      parseProgress(raw);
    } catch {
      throw new Error(
        "无法读取这个学习档案，未覆盖原记录。请先保留备份并切换其他档案。",
      );
    }
  }
  if (expected) {
    const previous = parseProgress(JSON.stringify(expected));
    let raw: string | null;
    try {
      raw = readEffectiveSave(profileId);
    } catch {
      throw new Error(SAVE_FAILED);
    }
    let current = createInitialProgress();
    if (raw !== null) {
      try {
        current = parseProgress(raw);
      } catch {
        /* An unreadable save uses the same fresh fallback as loadProgress. */
      }
    }
    if (JSON.stringify(current) !== JSON.stringify(previous))
      throw new SaveConflictError();
  }
  try {
    localStorage.setItem(key, serialized);
  } catch {
    throw new Error(SAVE_FAILED);
  }
}
