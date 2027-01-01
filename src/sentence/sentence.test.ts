import { describe, expect, it } from "vitest";
import { buildDraft } from "./draft";
import { basic } from "./library-basic";
import {
  EXAMPLES,
  findLessons,
  lessonFor,
  lessonGroups,
  lessons,
  openLesson,
} from "./library";
import { checkPractice } from "./practice";
import { EN_ROLES, ZH_ROLES, linked, readAnalysis, readInput } from "./schema";
import { blocksOf, detailOf, layersOf } from "./view-model";

const all = lessons.map(({ id }) => [id, openLesson(id)!] as const);

describe("the prepared sentences", () => {
  it("has thirty by grammar, thirty by situation, and the six suggestions", () => {
    expect(lessons).toHaveLength(60);
    expect(new Set(lessons.map(({ zh }) => zh)).size).toBe(60);
    expect(new Set(lessons.map(({ id }) => id)).size).toBe(60);
    expect(lessonGroups.scene).toEqual([
      "点餐和购物",
      "出行和问路",
      "工作和约时间",
      "身体和看病",
      "家人和朋友",
      "想法和沟通",
    ]);
    for (const group of lessonGroups.scene)
      expect(lessons.filter((item) => item.group === group)).toHaveLength(5);
    expect(lessonGroups.grammar).toEqual([
      "基础句型",
      "中文特殊结构",
      "时态和语态",
      "复杂语法",
    ]);
    for (const id of EXAMPLES) expect(openLesson(id)).not.toBeNull();
    expect(lessonFor("你今天忙吗")).toBe("busy");
    expect(lessonFor("你明天忙吗")).toBeNull();
  });
  it.each(all)(
    "%s: every part stands in the sentence and leads somewhere",
    (_, analysis) => {
      for (const [sentence, parts, roles] of [
        [analysis.originalText, analysis.chineseSegments, ZH_ROLES],
        [analysis.translation, analysis.englishSegments, EN_ROLES],
      ] as const) {
        let from = 0;
        for (const part of parts) {
          expect(sentence.slice(part.start, part.end)).toBe(part.text);
          expect(part.start).toBeGreaterThanOrEqual(from);
          expect(roles).toHaveProperty(part.role);
          from = part.end;
        }
        expect(
          parts
            .map(({ text }) => text)
            .join("")
            .replace(/\s/g, ""),
        ).toBe(sentence.replace(/[\s。？，！.?,!]/g, ""));
      }
      for (const { id } of [
        ...analysis.chineseSegments,
        ...analysis.englishSegments,
      ]) {
        const detail = detailOf(analysis, id)!;
        // Both ways: what lights up there lights this one up as well.
        for (const other of detail.ids)
          expect(linked(analysis, other).ids).toContain(id);
        expect(detail.others.length + detail.notes.length).toBeGreaterThan(0);
      }
      expect(analysis.grammarPoints.length).toBeGreaterThan(0);
      expect(analysis.languageDifferences.length).toBeGreaterThan(0);
      expect(analysis.practiceItems.length).toBeGreaterThanOrEqual(2);
    },
  );
  it("keeps to the grammar of each language", () => {
    for (const [id, analysis] of all) {
      // A particle is never a translation of one word.
      for (const part of analysis.chineseSegments) {
        if (/^[吗呢吧了过]$/.test(part.text))
          for (const link of linked(analysis, part.id).links)
            expect(link.kind, `${id} ${part.text}`).not.toBe("word");
        // A Chinese adjective is a predicate of its own.
        expect(part.role).not.toBe("表语");
      }
      for (const part of analysis.englishSegments) {
        // "be" before "-ing" or a participle only helps, before a state it links.
        if (part.role === "助动词") expect(part.pos).not.toMatch(/^形容词/);
        // A kind of word is no role.
        expect(part.role).not.toMatch(/词$(?<!动词|否定词|引导词)/);
      }
    }
    const dark = openLesson("dark")!;
    expect(dark.tenseAndAspect.name).not.toContain("过去");
    expect(openLesson("worked")!.tenseAndAspect.name).toBe("现在完成时");
    expect(openLesson("solved")!.voice).toBe("被动语态");
    // No lesson claims that only one translation is right.
    expect(JSON.stringify(all)).not.toMatch(
      /只能这样(?:说|翻译)|唯一(?:的)?(?:正确|说法)/,
    );
  });
  it("never calls a sentence wrong that it gives as right elsewhere", () => {
    const key = (text: string) =>
      text
        .toLowerCase()
        .replace(/[^a-z0-9' ]/g, "")
        .trim();
    const right = new Set(
      all.flatMap(([, item]) =>
        [
          item.translation,
          ...item.alternativeTranslations.map(({ en }) => en),
          ...item.practiceItems.flatMap(({ en, accepted }) => [
            en,
            ...accepted,
          ]),
          ...item.grammarPoints.map(({ example }) => example.en),
        ].map(key),
      ),
    );
    for (const [id, { grammarPoints }] of all)
      for (const { mistake } of grammarPoints) {
        if (!mistake) continue;
        expect(right.has(key(mistake.wrong)), `${id}: ${mistake.wrong}`).toBe(
          false,
        );
        expect(key(mistake.right)).not.toBe(key(mistake.wrong));
      }
  });
  it("puts every part into the clause whose words it is", () => {
    const bare = (text: string) =>
      text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    for (const [id, item] of all)
      for (const [side, parts] of [
        ["zh", item.chineseSegments],
        ["en", item.englishSegments],
      ] as const)
        for (const part of parts) {
          const clause = item.clauses.find((one) => one.id === part.clause)!;
          expect(bare(clause[side]), `${id}: ${part.text}`).toContain(
            bare(part.text),
          );
        }
  });
  it("finds a sentence by its words, and a lesson by the sentences of its practice", () => {
    const first = (query: string) => {
      const [hit] = findLessons(query);
      return hit && [hit.id, hit.via];
    };
    expect(first("下雨")).toEqual(["if-rain", ""]);
    expect(first("请假")).toEqual(["day-off", ""]);
    expect(first("我想请假")).toEqual(["day-off", ""]);
    expect(first("过敏")).toEqual(["allergic", ""]);
    expect(first("发烧")).toEqual(["headache", "她发烧了。"]);
    expect(findLessons("发烧")).toHaveLength(1);
    expect(findLessons("点餐")).toHaveLength(5);
    expect(first("多少钱")![0]).toBe("how-much");
    expect(first("allergic")![0]).toBe("allergic");
    for (const nothing of ["宇宙飞船", "", "？！", "zebra"])
      expect(findLessons(nothing), nothing).toEqual([]);
    const ids = findLessons("我").map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("shows the longer ones in layers", () => {
    expect(layersOf(openLesson("love")!)).toEqual([]);
    expect(
      layersOf(openLesson("if-rain")!).map(({ name, en }) => [name, en]),
    ).toEqual([
      ["主句", "I won't go out"],
      ["状语从句", "If it rains tomorrow"],
    ]);
    expect(layersOf(openLesson("the-book")!).map(({ name }) => name)).toEqual([
      "主句",
      "定语从句",
    ]);
  });
  it("explains 吗 as a change of order, not as a word", () => {
    const busy = openLesson("busy")!;
    const { zh } = blocksOf(busy);
    const detail = detailOf(busy, zh.find(({ text }) => text === "吗")!.id)!;
    expect(detail.others).toEqual(["Are"]);
    expect(detail.notes[0]).toMatch(/不是“吗”的翻译/);
    expect(busy.wordOrderChanges[0].from).toBe("You are busy today.");
  });
});

describe("the check every analysis passes", () => {
  const draft = basic.find(({ id }) => id === "busy")!;
  const raw = () => structuredClone(buildDraft(draft));
  it("counts the positions of repeated words in order", () => {
    const analysis = readAnalysis({
      ...raw(),
      originalText: "他说他忙",
      translation: "He says he is busy.",
      chineseSegments: ["他", "说", "他", "忙"].map((text) => ({
        text,
        role: "主语",
        pos: "词",
        simple: "谁",
      })),
      englishSegments: ["He", "says", "he", "is", "busy"].map((text) => ({
        text,
        role: "主语",
        pos: "词",
        simple: "谁",
      })),
      alignments: [
        { zh: [1], en: [1], kind: "word" },
        { zh: [2], en: [2], kind: "word" },
        { zh: [3], en: [3], kind: "word" },
        { zh: [4], en: [4, 5], kind: "word" },
      ],
      clauses: [{ kind: "main", zh: "他说他忙", en: "He says he is busy" }],
    });
    expect(analysis.chineseSegments.map(({ start }) => start)).toEqual([
      0, 1, 2, 3,
    ]);
    expect(analysis.englishSegments[2]).toMatchObject({ start: 8, end: 10 });
  });
  it.each<[string, (value: ReturnType<typeof raw>) => void]>([
    ["a missing word", (value) => void value.englishSegments.pop()],
    [
      "a word from elsewhere",
      (value) => void (value.chineseSegments[0].text = "您"),
    ],
    [
      "a clause that hangs on itself",
      (value) =>
        void (value.clauses = [
          { kind: "main", zh: "", en: "Are you busy today", parent: 1 },
        ]),
    ],
    [
      "a clause that is not there",
      (value) => void (value.clauses[0].en = "Is he busy"),
    ],
    ["no main clause", (value) => void (value.clauses[0].kind = "object")],
    [
      "a tense of no kind",
      (value) =>
        void ((value as unknown as { tenseAndAspect: unknown }).tenseAndAspect =
          null),
    ],
    [
      "Chinese as the translation",
      (value) => void (value.translation = "你今天忙吗"),
    ],
  ])("turns down %s", (_, change) => {
    const value = raw();
    change(value);
    expect(() => readAnalysis(value)).toThrow();
  });
  it("knows what is no sentence yet", () => {
    for (const text of ["", "   ", "。。！？", "hello there", "忙".repeat(151)])
      expect(readInput(text).ok, text.slice(0, 5)).toBe(false);
    for (const text of ["我用 Excel 做报表。", "忙", "忙".repeat(150)])
      expect(readInput(text).ok).toBe(true);
  });
});

describe("another sentence with the same grammar", () => {
  const item = (id: string, at: number) => openLesson(id)!.practiceItems[at];
  it("accepts every listed answer, and none of them twists a rule", () => {
    for (const [id, analysis] of all)
      for (const practice of analysis.practiceItems)
        for (const line of [practice.en, ...practice.accepted])
          expect(checkPractice(practice, line).outcome, `${id}: ${line}`).toBe(
            "right",
          );
  });
  it("names what is turned round and leaves the rest to the learner", () => {
    expect(checkPractice(item("busy", 0), "Are you tired today").outcome).toBe(
      "right",
    );
    expect(checkPractice(item("busy", 0), "你好").outcome).toBe("fix");
    expect(
      checkPractice(item("why-not", 0), "Why didn't you called yesterday?")
        .outcome,
    ).toBe("fix");
    expect(
      checkPractice(item("doctor", 0), "I study at a school.").outcome,
    ).toBe("self");
  });
});
