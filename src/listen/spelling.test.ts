import { describe, expect, it } from "vitest";
import { checkDictation, orderFeedback, spellingHint } from "./spelling";

describe("dictation feedback", () => {
  it("shows a slip of spelling instead of a missing word", () => {
    expect(checkDictation("honest corners", "honset corners")).toEqual({
      ok: false,
      message:
        "拼写差一点：你写的是 honset，原词是 honest，看看 e 和 s 的顺序。",
    });
    expect(spellingHint("office", "ofice")).toContain("少了一个字母 f");
    expect(spellingHint("office", "offfice")).toContain("多了一个字母 f");
    expect(spellingHint("phase", "phose")).toContain("第 3 个字母");
  });
  it("still reports a word that was not heard or not written", () => {
    expect(checkDictation("honest corners", "corners").message).toBe(
      "一共 2 个空，你写了 1 个词。漏了 honest。",
    );
    // The slip is not counted as the missing word.
    expect(
      checkDictation("honest cutting corners", "honset corners").message,
    ).toBe("一共 3 个空，你写了 2 个词。漏了 cutting。");
    expect(checkDictation("core phase", "core face").message).toContain(
      "第 2 个空是 phase",
    );
    expect(checkDictation("core phase", "phase core").message).toContain(
      "顺序",
    );
    expect(checkDictation("core phase", "Core, phase. now").message).toContain(
      "多了 now",
    );
    expect(spellingHint("the", "teh")).toBeNull();
  });
  it("accepts capitals and punctuation", () => {
    expect(checkDictation("core phase", "Core, phase.").ok).toBe(true);
    expect(checkDictation("let's", "Let’s").ok).toBe(true);
  });
});

describe("orderFeedback", () => {
  const report = "I'll put together a short report for the team.";
  it("says that another order can be good English", () => {
    expect(
      orderFeedback(report, "I'll put a short report together for the team"),
    ).toContain("英语里也说得通");
    expect(
      orderFeedback(
        "Put your phone away an hour before bed.",
        "Put away your phone an hour before bed",
      ),
    ).toContain("英语里也说得通");
  });
  it("makes no such claim for other changes", () => {
    for (const [reference, answer] of [
      [report, "I'll put for the team together a short report"],
      ["Try turning it off and on.", "Try turning off it and on"],
      ["Put it together now.", "Put together it now"],
    ])
      expect(orderFeedback(reference, answer)).toMatch(/顺序和原音不同/);
  });
});
