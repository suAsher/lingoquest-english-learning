import { describe, expect, it } from "vitest";
import { checkRoute } from "./directions";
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
    expect(checkRoute(route, "Could you say that again?")).toBeNull();
    expect(checkRoute(route, "")).toBeNull();
  });
});
