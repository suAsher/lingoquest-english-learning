import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../App";
import { createInitialProgress } from "../learning/engine";
import { getProfileStorageKey } from "../learning/storage";
import { PROFILE_SESSION_KEY } from "../learning/profiles";
const id = "44444444-4444-4444-8444-444444444444";
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem(
    getProfileStorageKey(`account-${id}`),
    JSON.stringify({ ...createInitialProgress(), name: "Account learner" }),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("uses a forced account namespace without selecting a guest directory entry", () => {
  const onOpenAccount = vi.fn();
  render(<App account={{ profileId: `account-${id}`, onOpenAccount }} />);
  expect(sessionStorage.getItem(PROFILE_SESSION_KEY)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /切换学习档案/ }));
  expect(onOpenAccount).toHaveBeenCalled();
  expect(screen.queryByRole("dialog", { name: /学习档案/ })).toBeNull();
});
