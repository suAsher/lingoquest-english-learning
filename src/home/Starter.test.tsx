import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import type { Progress } from "../learning/types";
import { scenes } from "../study/starter";
import Starter, { type ContinueTo } from "./Starter";

afterEach(cleanup);

function Harness({ open }: { open: (target: ContinueTo) => void }) {
  const [progress, setProgress] = useState<Progress>(createInitialProgress);
  return (
    <Starter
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
