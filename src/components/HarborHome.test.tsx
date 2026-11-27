import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HarborHome from "./HarborHome";
import { createInitialProgress } from "../learning/engine";
afterEach(cleanup);
it("offers one immediate chapter action and keeps old resources behind more practice", () => {
  const onHarbor = vi.fn(),
    onReview = vi.fn(),
    onMode = vi.fn();
  render(
    <HarborHome
      progress={createInitialProgress()}
      onHarbor={onHarbor}
      onReview={onReview}
      onMode={onMode}
      onCourse={vi.fn()}
      onScenario={vi.fn()}
      onLegacy={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "开始海港灯塔" }));
  expect(onHarbor).toHaveBeenCalledOnce();
  expect(screen.queryByRole("tab")).toBeNull();
  fireEvent.click(screen.getByText("更多练习"));
  fireEvent.click(
    screen.getByRole("button", { name: /今天学的，记得再见一面/ }),
  );
  expect(onReview).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("tab", { name: "轻课堂" }));
  expect(onMode).toHaveBeenCalledWith("class");
});
it("resumes the exact unfinished phase without resetting the run", async () => {
  const { createHarborState, applyHarborAction } =
    await import("../harbor/engine");
  const harbor = applyHarborAction(
    createHarborState(),
    { type: "start" },
    "2026-10-29",
  );
  const onHarbor = vi.fn();
  render(
    <HarborHome
      progress={{ ...createInitialProgress(), harbor }}
      onHarbor={onHarbor}
      onReview={vi.fn()}
      onMode={vi.fn()}
      onCourse={vi.fn()}
      onScenario={vi.fn()}
      onLegacy={vi.fn()}
    />,
  );
  expect(screen.getByText("码头 · 听清伙伴的需要")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "继续冒险" }));
  expect(onHarbor).toHaveBeenCalledOnce();
  expect(harbor.run?.phase).toBe("briefing");
});
it("keeps old saves without a chapter and does not offer a dead primary button", () => {
  const progress = createInitialProgress();
  delete progress.harbor;
  render(
    <HarborHome
      progress={progress}
      onReview={vi.fn()}
      onMode={vi.fn()}
      onCourse={vi.fn()}
      onScenario={vi.fn()}
      onLegacy={vi.fn()}
    />,
  );
  expect(screen.queryByRole("button", { name: "开始海港灯塔" })).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("章节暂时无法打开");
});
it("keeps explicit old dialogue resume and review available in the journal", async () => {
  const { applyAdventureAction } = await import("../adventure/engine");
  const p = applyAdventureAction(createInitialProgress(), {
    type: "start",
    encounterId: "camp-cafe",
    intentId: "snack",
  }).progress;
  const onEncounter = vi.fn();
  render(
    <HarborHome
      progress={p}
      onReview={vi.fn()}
      onMode={vi.fn()}
      onCourse={vi.fn()}
      onScenario={vi.fn()}
      onLegacy={vi.fn()}
      onEncounter={onEncounter}
    />,
  );
  fireEvent.click(screen.getByText("更多练习"));
  fireEvent.click(screen.getByText("我的表达与远征记录"));
  fireEvent.click(
    screen.getByRole("button", { name: "继续这段对话：灯塔咖啡车" }),
  );
  expect(onEncounter).toHaveBeenCalledWith(p.adventure.activeAttemptId);
  expect(
    document.querySelector(".harbor-home-landscape")?.getAttribute("src"),
  ).toBe("/art/harbor-scene.webp");
});
