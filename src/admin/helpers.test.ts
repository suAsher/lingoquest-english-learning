import { describe, expect, it, vi } from "vitest";
import {
  yuanToCents,
  money,
  safeDetails,
  summarizeProgress,
  downloadJson,
} from "./helpers";

describe("admin display and input boundaries", () => {
  it("converts decimal currency using exact integer digits", () => {
    expect(yuanToCents("9.90")).toBe(990);
    expect(yuanToCents("0.29")).toBe(29);
    expect(yuanToCents("199")).toBe(19900);
    expect(yuanToCents(" 1.5 ")).toBe(150);
    expect(money(990)).toBe("¥9.90");
  });
  it.each(["-1", "NaN", "1e3", "1.005", "", "9999999999999999999"])(
    "rejects invalid amount %s",
    (value) => {
      expect(() => yuanToCents(value)).toThrow("金额");
    },
  );
  it("omits secrets from nested audit details", () => {
    expect(
      safeDetails({
        reason: "核对完成",
        password: "secret",
        nested: { activationToken: "private", amountCents: 990 },
        recoveryCodes: ["secret"],
      }),
    ).toEqual({ reason: "核对完成", nested: { amountCents: 990 } });
  });
  it("summarizes only uploaded progress with no invented level", () => {
    expect(summarizeProgress({ revision: 0, progress: null })).toEqual([
      "尚无上传的学习记录",
    ]);
    expect(
      summarizeProgress({
        revision: 3,
        progress: { completedLessons: ["a", "b"], words: { hello: 1 }, xp: 24 },
      }),
    ).toContain("云端版本：3");
  });
  it("summarizes actual lessons, learning days and review cards", () => {
    expect(
      summarizeProgress({
        revision: 4,
        progress: {
          completedLessons: ["one"],
          xp: 24,
          history: { "2026-11-07": {} },
          reviews: { hello: {} },
        },
      }),
    ).toEqual([
      "云端版本：4",
      "累计经验：24",
      "已完成课程：1 节",
      "早期网页课程的学习日：1 天",
      "复习卡片：1 张",
    ]);
  });
  it("downloads uploaded data and releases the object URL", () => {
    vi.useFakeTimers();
    const create = vi.fn().mockReturnValue("blob:test");
    const revoke = vi.fn();
    vi.stubGlobal("URL", { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    downloadJson({ revision: 4 }, "record.json");
    expect(create).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith("blob:test");
    vi.useRealTimers();
    vi.unstubAllGlobals();
    click.mockRestore();
  });
});

import { loginMethods } from "./UsersPanel";
it("names how a person signs in", () => {
  const base = {
    status: "active",
    passwordSet: true,
    wechatBound: false,
  } as never;
  expect(loginMethods(base)).toBe("账号密码");
  expect(
    loginMethods({ ...(base as object), wechatBound: true } as never),
  ).toBe("账号密码 + 微信");
  expect(
    loginMethods({
      status: "active",
      passwordSet: false,
      wechatBound: true,
    } as never),
  ).toBe("微信");
  expect(loginMethods({ status: "pending", passwordSet: false } as never)).toBe(
    "待激活",
  );
});
