import { createInitialProgress } from "./engine";
import {
  DEFAULT_PROFILE_ID,
  getProfileStorageKey,
  getLegacyProfileStorageKeys,
  loadProgressWithStatus,
  parseProgress,
} from "./storage";

export {
  DEFAULT_PROFILE_ID,
  getProfileStorageKey,
  getPreviousProfileStorageKey,
  getLegacyProfileStorageKeys,
  getProfileLockName,
  isProfileProgressEvent,
} from "./storage";

export const PROFILE_DIRECTORY_KEY = "lingoquest.profiles.v1";
export const PROFILE_SESSION_KEY = "lingoquest.profile.current";
export const PROFILE_LAST_ACTIVE_KEY = "lingoquest.profile.last-active";
export const MAX_PROFILES = 8;
const DIRECTORY_ERROR =
  "无法读取本机档案目录。原数据未被修改；暂时不能新增档案，原有默认档案仍可使用。";

interface ProfileEntry {
  id: string;
  createdAt: string;
}
interface ProfileDirectory {
  version: 1;
  profiles: ProfileEntry[];
}
export interface LearningProfile {
  id: string;
  name: string;
  xp: number;
  createdAt: string | null;
  readError: string | null;
}

function readDirectory(): ProfileDirectory {
  const raw = localStorage.getItem(PROFILE_DIRECTORY_KEY);
  if (raw === null) return { version: 1, profiles: [] };
  if (raw.length > 10_000) throw new Error(DIRECTORY_ERROR);
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error(DIRECTORY_ERROR);
  const record = data as Record<string, unknown>;
  if (
    record.version !== 1 ||
    !Array.isArray(record.profiles) ||
    record.profiles.length >= MAX_PROFILES
  )
    throw new Error(DIRECTORY_ERROR);
  const ids = new Set<string>();
  const profiles = record.profiles.map((item: unknown): ProfileEntry => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error(DIRECTORY_ERROR);
    const entry = item as Record<string, unknown>;
    if (
      typeof entry.id !== "string" ||
      entry.id === DEFAULT_PROFILE_ID ||
      entry.id.startsWith("account-") ||
      ids.has(entry.id) ||
      typeof entry.createdAt !== "string" ||
      entry.createdAt.length > 30
    )
      throw new Error(DIRECTORY_ERROR);
    getProfileStorageKey(entry.id);
    const date = new Date(entry.createdAt);
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString() !== entry.createdAt
    )
      throw new Error(DIRECTORY_ERROR);
    ids.add(entry.id);
    return { id: entry.id, createdAt: entry.createdAt };
  });
  return { version: 1, profiles };
}

function describeProfile(
  id: string,
  createdAt: string | null,
): LearningProfile {
  const loaded = loadProgressWithStatus(id);
  return {
    id,
    name: loaded.error ? "档案待恢复" : loaded.progress.name,
    xp: loaded.progress.xp,
    createdAt,
    readError: loaded.error,
  };
}

export function loadProfileDirectoryWithStatus(): {
  profiles: LearningProfile[];
  error: string | null;
} {
  const original = describeProfile(DEFAULT_PROFILE_ID, null);
  try {
    const directory = readDirectory();
    return {
      profiles: [
        original,
        ...directory.profiles.map((entry) =>
          describeProfile(entry.id, entry.createdAt),
        ),
      ],
      error: null,
    };
  } catch {
    return { profiles: [original], error: DIRECTORY_ERROR };
  }
}

function knownProfileIds(): string[] {
  return [
    DEFAULT_PROFILE_ID,
    ...readDirectory().profiles.map((profile) => profile.id),
  ];
}

export function getRememberedProfileId(): string {
  let ids: string[];
  try {
    ids = knownProfileIds();
  } catch {
    return DEFAULT_PROFILE_ID;
  }
  try {
    const current = sessionStorage.getItem(PROFILE_SESSION_KEY);
    if (current && ids.includes(current)) return current;
  } catch {
    /* The most-recent profile is still usable if tab storage is unavailable. */
  }
  try {
    const previous = localStorage.getItem(PROFILE_LAST_ACTIVE_KEY);
    if (previous && ids.includes(previous)) return previous;
  } catch {
    /* Opening the original profile does not require remembering a selection. */
  }
  return DEFAULT_PROFILE_ID;
}

export function rememberProfile(id: string): { rememberedForNewTabs: boolean } {
  getProfileStorageKey(id);
  let ids: string[];
  try {
    ids = knownProfileIds();
  } catch {
    if (id !== DEFAULT_PROFILE_ID) throw new Error(DIRECTORY_ERROR);
    ids = [DEFAULT_PROFILE_ID];
  }
  if (!ids.includes(id))
    throw new Error("找不到这个学习档案，请重新打开档案列表。");
  try {
    sessionStorage.setItem(PROFILE_SESSION_KEY, id);
  } catch {
    throw new Error("浏览器无法记住当前档案，请检查会话存储权限后再切换。");
  }
  try {
    localStorage.setItem(PROFILE_LAST_ACTIVE_KEY, id);
    return { rememberedForNewTabs: true };
  } catch {
    return { rememberedForNewTabs: false };
  }
}

function generateUnusedId(directory: ProfileDirectory): string {
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = crypto.randomUUID();
    const key = getProfileStorageKey(id);
    if (
      !directory.profiles.some((profile) => profile.id === id) &&
      localStorage.getItem(key) === null &&
      getLegacyProfileStorageKeys(id).every(
        (oldKey) => localStorage.getItem(oldKey) === null,
      )
    )
      return id;
  }
  throw new Error("暂时无法创建独立档案，请稍后再试。");
}

export async function createProfile(name: string): Promise<string> {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 24)
    throw new Error("请填写 1–24 个字符的称呼。");
  const create = () => {
    let directory: ProfileDirectory;
    try {
      directory = readDirectory();
    } catch {
      throw new Error(DIRECTORY_ERROR);
    }
    if (directory.profiles.length + 1 >= MAX_PROFILES)
      throw new Error("本机最多保留 8 个学习档案。");
    try {
      const id = generateUnusedId(directory);
      const progress = parseProgress(
        JSON.stringify({ ...createInitialProgress(), name: name.trim() }),
      );
      localStorage.setItem(getProfileStorageKey(id), JSON.stringify(progress));
      const next: ProfileDirectory = {
        version: 1,
        profiles: [
          ...directory.profiles,
          { id, createdAt: new Date().toISOString() },
        ],
      };
      localStorage.setItem(PROFILE_DIRECTORY_KEY, JSON.stringify(next));
      return id;
    } catch {
      throw new Error(
        "学习档案未能创建，请检查浏览器存储空间和权限后重试。已有档案未被修改。",
      );
    }
  };
  if (navigator.locks?.request)
    return navigator.locks.request("lingoquest-profile-directory", create);
  return create();
}
