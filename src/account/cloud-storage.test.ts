import { beforeEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import {
  getProfileStorageKey,
  saveProgress,
  loadProgress,
} from "../learning/storage";
import {
  loadProfileDirectoryWithStatus,
  PROFILE_DIRECTORY_KEY,
} from "../learning/profiles";
const id = "12345678-1234-4234-8234-123456789abc";
beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
it("keeps an account in its explicit separate namespace", () => {
  const account = `account-${id}`;
  expect(getProfileStorageKey(account)).toContain(account);
  localStorage.setItem(
    getProfileStorageKey(account),
    JSON.stringify(createInitialProgress()),
  );
  saveProgress(
    { ...createInitialProgress(), name: "Account" },
    undefined,
    account,
  );
  expect(loadProgress(account).name).toBe("Account");
  expect(loadProgress().name).not.toBe("Account");
  expect(() => getProfileStorageKey("account-default")).toThrow();
});
it("rejects account ids inside the freely selectable guest directory", () => {
  localStorage.setItem(
    PROFILE_DIRECTORY_KEY,
    JSON.stringify({
      version: 1,
      profiles: [
        { id: `account-${id}`, createdAt: "2026-11-06T00:00:00.000Z" },
      ],
    }),
  );
  expect(loadProfileDirectoryWithStatus().error).toBeTruthy();
  expect(loadProfileDirectoryWithStatus().profiles).toHaveLength(1);
});
