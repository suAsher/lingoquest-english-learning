import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import { createInitialProgress } from "./learning/engine";
import { getProfileStorageKey } from "./learning/storage";

const shown = vi.hoisted(() => vi.fn());
vi.mock("./scripts/ScriptStudio", () => ({
  default: (props: { profileId: string; api?: unknown }) => {
    shown(props);
    return <section aria-label="私人讲稿工作台">{props.profileId}</section>;
  },
}));
beforeEach(() => {
  localStorage.clear();
  // Someone who has already said who they are; Welcome has its own test.
  localStorage.setItem("lingoquest.role", "any");
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  shown.mockClear();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("opens personal scripts from Today with the current guest profile", () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "我的讲稿" }));
  expect(
    screen.getByRole("region", { name: "私人讲稿工作台" }).textContent,
  ).toBe("default");
  expect(shown.mock.calls.at(-1)?.[0].api).toBeUndefined();
});

it("keeps scripts reachable from Mine while preserving the five main destinations", () => {
  render(<App />);
  const navigation = within(screen.getByRole("navigation", { name: "主导航" }));
  expect(navigation.getAllByRole("button")).toHaveLength(5);
  fireEvent.click(navigation.getByRole("button", { name: /^我的/ }));
  fireEvent.click(screen.getByRole("button", { name: "我的讲稿" }));
  expect(screen.getByRole("region", { name: "私人讲稿工作台" })).toBeTruthy();
});

it("passes the verified account API through to the private script repository", () => {
  const id = "44444444-4444-4444-8444-444444444444";
  const profileId = `account-${id}`;
  const api = vi.fn();
  localStorage.setItem(
    getProfileStorageKey(profileId),
    JSON.stringify(createInitialProgress()),
  );
  render(
    <App account={{ profileId, onOpenAccount: vi.fn(), scriptsApi: api }} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "我的讲稿" }));
  expect(shown.mock.calls.at(-1)?.[0]).toMatchObject({ profileId, api });
});

it("opens a shared entry URL without putting private text in the URL", () => {
  window.history.replaceState(null, "", "/#/scripts");
  render(<App />);
  expect(screen.getByRole("region", { name: "私人讲稿工作台" })).toBeTruthy();
  fireEvent.click(
    within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
      "button",
      { name: /^今天/ },
    ),
  );
  // Only the page name goes into the address, never any script text.
  expect(window.location.hash).toBe("#/today");
});

it("allows the editor to block navigation when a draft could not be retained", () => {
  window.history.replaceState(null, "", "/#/scripts");
  render(<App />);
  const protect = (event: Event) => event.preventDefault();
  window.addEventListener("lingoquest:before-leave-scripts", protect);
  try {
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "主导航" })).getByRole(
        "button",
        { name: /^今天/ },
      ),
    );
    expect(screen.getByRole("region", { name: "私人讲稿工作台" })).toBeTruthy();
    expect(window.location.hash).toBe("#/scripts");
  } finally {
    window.removeEventListener("lingoquest:before-leave-scripts", protect);
  }
});
