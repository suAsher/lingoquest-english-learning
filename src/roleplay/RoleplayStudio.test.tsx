import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type ApiCall, type ApiOptions } from "../account/api";
import { localDate } from "../learning/engine";
import { addDays } from "./model";
import RoleplayStudio from "./RoleplayStudio";

vi.mock("../conversation/SpeechDraft", () => ({
  default: ({ onConfirm }: { onConfirm: (value: string) => void }) => (
    <button onClick={() => onConfirm("We are looking into it.")}>
      测试转写
    </button>
  ),
}));

const SESSION = "6b0f5c8e-2d4a-4c1e-9f3a-1a2b3c4d5e6f";
const at = "2026-11-28T03:00:00.000Z";

function fakeServer() {
  const calls: { path: string; options: ApiOptions }[] = [];
  let failNextTurn = false;
  let cards: { cards: unknown[]; revision: number } = {
    cards: [],
    revision: 0,
  };
  let session = {
    id: SESSION,
    scenarioId: "incident-update",
    status: "active",
    turns: [
      { id: "p0", role: "partner", text: "What is going on?", at },
    ] as Record<string, unknown>[],
    objectives: { acknowledge: "open", status: "open", "next-update": "open" },
    debrief: null as unknown,
    revision: 1,
    createdAt: at,
    updatedAt: at,
  };
  const api: ApiCall = async (path, options = {}) => {
    calls.push({ path, options });
    const method = options.method ?? "GET";
    const body = options.body as Record<string, unknown>;
    if (path === "/api/me/roleplay/capabilities")
      return {
        enabled: true,
        reason: null,
        remainingTurns: 79,
        dailyTurns: 80,
        consentVersion: "roleplay-text-v1",
        maxUserTurns: 12,
        maxTurnChars: 400,
      };
    if (path === "/api/me/roleplay/sessions" && method === "GET")
      return { items: [] };
    if (path === "/api/me/roleplay/sessions" && method === "POST")
      return session;
    if (path.endsWith("/turns")) {
      if (failNextTurn) {
        failNextTurn = false;
        throw new ApiError(
          "ROLEPLAY_TIMEOUT",
          "对方回复等待超时，你的输入已保留，请稍后重试。",
          504,
        );
      }
      session = {
        ...session,
        revision: session.revision + 1,
        turns: [
          ...session.turns,
          {
            id: `u${session.revision}`,
            role: "user",
            text: body.text,
            source: body.source,
            at,
          },
          {
            id: `p${session.revision}`,
            role: "partner",
            text: "When is the next update?",
            at,
          },
        ],
        objectives: { ...session.objectives, acknowledge: "likely_met" },
      };
      return session;
    }
    if (path.endsWith("/finish")) {
      session = {
        ...session,
        status: "finished",
        revision: session.revision + 1,
        debrief: {
          objectives: [
            { id: "acknowledge", met: true, evidence: "Sorry about this" },
            { id: "status", met: false, evidence: null },
            { id: "next-update", met: false, evidence: null },
          ],
          suggestions: [
            {
              original: "Sorry about this",
              better: "I'm sorry about this.",
              whyZh: "加上主语更完整。",
              category: "grammar",
            },
          ],
          expressions: [
            {
              en: "I'll keep you posted.",
              zh: "我会随时同步进展。",
              example: "",
            },
          ],
          summaryZh: "你先表达了歉意。",
        },
      };
      return session;
    }
    if (path === "/api/me/roleplay/cards" && method === "GET") return cards;
    if (path === "/api/me/roleplay/cards" && method === "PUT") {
      cards = { cards: body.cards as unknown[], revision: cards.revision + 1 };
      return cards;
    }
    throw new Error(`Unexpected ${method} ${path}`);
  };
  return {
    api,
    calls,
    failTurnOnce: () => {
      failNextTurn = true;
    },
    setCards: (value: typeof cards) => {
      cards = value;
    },
    getCards: () => cards,
  };
}

beforeEach(() => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("RoleplayStudio", () => {
  it("explains that guests need an account", () => {
    render(<RoleplayStudio notify={vi.fn()} />);
    expect(screen.getByText(/登录后就能和 AI 对话/)).toBeTruthy();
    expect(screen.queryByText("开始对练")).toBeNull();
  });

  it("requires consent, runs a conversation, retries safely and saves a card", async () => {
    const server = fakeServer();
    render(<RoleplayStudio api={server.api} notify={vi.fn()} />);
    await screen.findByText(/今天还可以发送 79 次回复/);
    const startButtons = screen.getAllByRole("button", { name: "开始对练" });
    expect(
      startButtons.every((button) => (button as HTMLButtonElement).disabled),
    ).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    // Eight everyday scenes come first; the third workplace scene is the incident update.
    fireEvent.click(startButtons[10]);
    await screen.findByText("What is going on?");
    expect(
      server.calls.find((call) => call.options.method === "POST")?.options.body,
    ).toMatchObject({
      scenarioId: "incident-update",
      consentVersion: "roleplay-text-v1",
    });

    const box = screen.getByLabelText(/用英文回复/) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Sorry about this" } });
    server.failTurnOnce();
    fireEvent.click(screen.getByRole("button", { name: /发送/ }));
    await screen.findByRole("alert");
    expect(box.value).toBe("Sorry about this");
    fireEvent.click(screen.getByRole("button", { name: /发送/ }));
    await screen.findByText("When is the next update?");
    const turnBodies = server.calls
      .filter((call) => call.path.endsWith("/turns"))
      .map((call) => call.options.body as { requestId: string });
    expect(turnBodies).toHaveLength(2);
    expect(turnBodies[0].requestId).toBe(turnBodies[1].requestId);
    expect(screen.getByText("AI 判断似乎已完成")).toBeTruthy();

    fireEvent.click(screen.getByText("测试转写"));
    expect(box.value).toBe("We are looking into it.");
    fireEvent.change(box, { target: { value: "We are looking into it now." } });
    fireEvent.click(screen.getByRole("button", { name: /发送/ }));
    await waitFor(() =>
      expect(
        (
          server.calls.filter((call) => call.path.endsWith("/turns")).at(-1)
            ?.options.body as { source: string }
        ).source,
      ).toBe("edited"),
    );

    await waitFor(() => expect(box.value).toBe(""));
    fireEvent.click(screen.getByRole("button", { name: "结束并查看建议" }));
    await screen.findByText("这次的建议");
    expect(screen.getByText(/AI 的建议，可能不准确/)).toBeTruthy();
    expect(screen.getByText("I'm sorry about this.")).toBeTruthy();
    expect(
      screen.getByText("Sorry about this", { selector: "q" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "加入表达卡" }));
    await screen.findByText(/已加入 1 张表达卡/);
    const saved = server.getCards();
    expect(saved.revision).toBe(1);
    expect(saved.cards[0]).toMatchObject({
      en: "I'll keep you posted.",
      origin: { scenarioId: "incident-update", sessionId: SESSION },
    });
  });

  it("reviews due cards with self-rating", async () => {
    const server = fakeServer();
    const today = localDate();
    server.setCards({
      revision: 3,
      cards: [
        {
          id: "0e7d2a10-7a6f-4b8e-8c1d-2f3e4a5b6c7d",
          en: "I'll keep you posted.",
          zh: "我会随时同步进展。",
          example: "",
          origin: { scenarioId: "incident-update", sessionId: SESSION },
          srs: { interval: 1, dueDay: today, lastDay: null, reviews: 0 },
          createdAt: at,
        },
      ],
    });
    render(<RoleplayStudio api={server.api} notify={vi.fn()} />);
    fireEvent.click(await screen.findByText("表达卡复习"));
    await screen.findByText("我会随时同步进展。");
    fireEvent.change(screen.getByLabelText(/用英文怎么说/), {
      target: { value: "I will keep you posted" },
    });
    fireEvent.click(screen.getByRole("button", { name: "查看参考说法" }));
    const note = screen.getByText(
      (_, element) =>
        element?.tagName === "P" &&
        (element.textContent ?? "").startsWith("与参考说法相比"),
    );
    // The shared tokenizer expands "I'll", so all five words line up.
    expect(note.textContent).toContain("相同 5 词，缺少 0 词，不同 0 词");
    fireEvent.click(screen.getByRole("button", { name: "想起来了" }));
    await screen.findByText(/今天没有到期的表达卡/);
    const card = server.getCards().cards[0] as {
      srs: { interval: number; dueDay: string };
    };
    expect(card.srs.interval).toBe(3);
    expect(card.srs.dueDay).toBe(addDays(today, 3));
  });
});
