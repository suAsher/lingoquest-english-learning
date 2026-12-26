import { describe, expect, it } from "vitest";
import { checkPromise, checkRoute, checkScene } from "./directions";
import { scenes } from "./starter";

const trip = scenes.find((scene) => scene.id === "trip")!;
const route = { steps: ["straight", "left"], gate: 5 };

describe("checkRoute", () => {
  it("accepts the published answers", () => {
    expect(trip.route).toEqual(route);
    expect(checkRoute(trip.route!, trip.model)).toBeNull();
    expect(checkRoute(trip.route!, trip.phrase)).toBeNull();
    expect(checkRoute(trip.swapRoute!, trip.reply)).toBeNull();
  });
  it("names a reversed order, a wrong turn, a missing step and a wrong gate", () => {
    expect(checkRoute(route, "Turn left, then go straight.")).toMatch(
      /顺序反了/,
    );
    expect(checkRoute(route, "Go straight, then turn right.")).toMatch(
      /方向说反/,
    );
    expect(checkRoute(route, "I turn left?")).toMatch(/还少一步：直走/);
    expect(checkRoute(route, "Gate six. Straight, then left.")).toMatch(/5 号/);
    expect(checkRoute(route, "Gate 5, straight and then left.")).toBeNull();
  });
  it("stays silent when the order is expressed another way or there is no route", () => {
    expect(checkRoute(route, "Turn left after going straight.")).toBeNull();
    expect(
      checkRoute(route, "Go straight, then left. Is that right?"),
    ).toBeNull();
    expect(checkRoute(route, "Go straight ahead and take a left.")).toBeNull();
    expect(checkRoute(route, "")).toBeNull();
  });
  it('follows what "first" belongs to', () => {
    const seven = trip.swapRoute!;
    expect(
      checkRoute(seven, "Turn right first, then go straight to Gate 7."),
    ).toBe("顺序反了。应该先直走，再右转，你先说的是右转。");
    expect(
      checkRoute(seven, "First turn right, then go straight to gate 7."),
    ).toMatch(/顺序反了/);
    for (const good of [
      "Go straight first, then turn right to gate 7.",
      "First go straight, then turn right.",
      "Turn right, but go straight first.",
      "Turn right, but first go straight.",
    ])
      expect(checkRoute(seven, good), good).toBeNull();
    expect(checkRoute(seven, "Go straight, but turn right first.")).toMatch(
      /顺序反了/,
    );
  });
  it("asks for the route when none is given", () => {
    expect(checkRoute(route, "Could you say that again?")).toMatch(
      /先做什么、再做什么/,
    );
  });
});

describe("checkPromise", () => {
  const meeting = scenes.find((scene) => scene.id === "career")!;
  const check = (answer: string) => checkScene(meeting, true, answer);
  it("accepts the reply and other ways to keep the deadline", () => {
    for (const good of [
      meeting.reply,
      "Not yet. I'll check with the client and confirm the scope by Friday morning.",
      "Not yet, but I can confirm it before Friday.",
      "I can't confirm it today, but I will confirm it by Friday.",
      "",
    ])
      expect(check(good), good).toBeNull();
  });
  it('names a later day, a wrong "until" and a refusal', () => {
    expect(check("I won't confirm the scope until next Monday.")).toBe(
      "期限变了。要求是周五前，你说的是要等到下周一才行。",
    );
    expect(check("I'll confirm it by Thursday.")).toContain("你说的是周四");
    expect(check("I'll confirm the scope after Friday.")).toContain("之后");
    expect(check("I won't confirm the scope by Friday.")).toContain("意思反了");
  });
  it("asks for a date when there is none, and leaves other scenes alone", () => {
    expect(check("Not yet. I'll confirm the scope soon.")).toContain("周五前");
    expect(checkScene(meeting, false, "March is tight.")).toBeNull();
    expect(checkPromise(meeting.swapPromise!, "")).toBeNull();
  });
});
