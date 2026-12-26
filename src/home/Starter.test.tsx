import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import type { Progress } from "../learning/types";
import { DEFAULT_PROFILE_ID } from "../learning/storage";
import { scenes } from "../study/starter";
import { allowKeeping } from "../study/kept";
import { changeKept, readKept } from "../study/kept-store";
import Starter, { type ContinueTo } from "./Starter";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function Harness({ open }: { open: (target: ContinueTo) => void }) {
  const [progress, setProgress] = useState<Progress>(createInitialProgress);
  return (
    <Starter
      profileId={DEFAULT_PROFILE_ID}
      progress={progress}
      id="trip"
      update={async (change) => {
        setProgress(change);
        return true;
      }}
      open={open}
      select={() => {}}
      close={() => {}}
    />
  );
}

it("corrects reversed directions and takes the learner's own words to the script", async () => {
  const open = vi.fn();
  render(<Harness open={open} />);
  const trip = scenes.find((scene) => scene.id === "trip")!;
  fireEvent.click(
    screen.getByRole("button", { name: trip.options[trip.answer] }),
  );
  const box = await screen.findByLabelText("我的回答");
  const answer = (text: string) => {
    fireEvent.change(box, { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "看看一种说法" }));
  };
  answer("Turn left, then go straight.");
  expect(screen.getByRole("alert").textContent).toMatch(/顺序反了/);
  fireEvent.click(screen.getByRole("button", { name: "改一改再核对" }));
  answer("Go straight, then left. Is that right?");
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "我已练过，查看小结" }));
  fireEvent.click(
    await screen.findByRole("button", { name: /用我的回答写讲稿/ }),
  );
  expect(open).toHaveBeenLastCalledWith({
    script: "trip",
    scriptText: "Go straight, then left. Is that right?",
  });
  fireEvent.click(screen.getByRole("button", { name: /看范文/ }));
  expect(open).toHaveBeenLastCalledWith({ script: "trip" });
});

async function finishTrip(own: string) {
  render(<Harness open={vi.fn()} />);
  const trip = scenes.find((scene) => scene.id === "trip")!;
  fireEvent.click(
    screen.getByRole("button", { name: trip.options[trip.answer] }),
  );
  fireEvent.change(await screen.findByLabelText("我的回答"), {
    target: { value: own },
  });
  fireEvent.click(screen.getByRole("button", { name: "看看一种说法" }));
  fireEvent.click(screen.getByRole("button", { name: /我已练过/ }));
  await screen.findByRole("heading", { name: "情景练习完成" });
}

it("keeps an answer on this device only after explaining, and only when asked", async () => {
  await finishTrip("Go straight, then turn left.");
  expect(localStorage.length).toBe(0);
  const keep = () =>
    fireEvent.click(screen.getByRole("button", { name: "保留这次回答" }));
  keep();
  expect(screen.getByText(/只存在这台设备，不会上传/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "不保留" }));
  expect(localStorage.length).toBe(0);
  keep();
  fireEvent.click(screen.getByRole("button", { name: "保留" }));
  expect(screen.getByText(/已保留在这台设备/)).toBeTruthy();
  const [item] = readKept(DEFAULT_PROFILE_ID).items;
  expect(item.answer).toBe("Go straight, then turn left.");
  expect(item.sample).toBe(scenes.find((s) => s.id === "trip")!.model);
});

it("does not offer to keep anything once that is switched off", async () => {
  changeKept(DEFAULT_PROFILE_ID, (state) => allowKeeping(state, false));
  await finishTrip("Go straight, then turn left.");
  expect(screen.queryByRole("button", { name: "保留这次回答" })).toBeNull();
});
