import { describe, expect, it } from "vitest";
import { buildDraft } from "./draft";
import { basic } from "./library-basic";
import {
  EXAMPLES,
  lessonFor,
  lessonGroups,
  lessons,
  openLesson,
} from "./library";
import { checkPractice } from "./practice";
import {
  EN_ROLES,
  INNER,
  ZH_ROLES,
  linked,
  readAnalysis,
  readInput,
} from "./schema";
import { blocksOf, detailOf, layersOf, ordersOf, rowsOf } from "./view-model";
import { findLessons, foundSections } from "./find";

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
        // Both ways: what lights up there lights this one up as well, and of the same kind.
        for (const way of ["ids", "kin"] as const)
          for (const other of detail[way])
            expect(detailOf(analysis, other)![way], `${id} ${other}`).toContain(
              id,
            );
        expect(detail.relations.length).toBeGreaterThan(0);
        for (const { kind, others } of detail.relations)
          expect(Boolean(others)).toBe(kind !== "none");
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
        expect(part.role).not.toMatch(
          /词$(?<!动词|否定词|引导词|连接词|介词|动名词)/,
        );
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
  it("shows a phrase as one part, and what governs the object inside it", () => {
    const keys = openLesson("forgot-keys")!;
    const { en } = blocksOf(keys);
    expect(
      rowsOf(en, keys.phrases).map(({ phrase, blocks }) => [
        phrase && `${phrase.text}|${phrase.kind}|${phrase.role}`,
        blocks.map(({ text, role }) => `${text}|${role}`).join(" "),
      ]),
    ).toEqual([
      [null, "I|主语"],
      [null, "forgot|谓语动词"],
      [
        "to bring my keys|不定式短语|宾语",
        "to bring|不定式 my|定语 keys|bring 的宾语",
      ],
    ]);
    const role = (id: string, text: string) => {
      const both = blocksOf(openLesson(id)!);
      return [...both.zh, ...both.en].find((item) => item.text === text)!.role;
    };
    expect(role("forgot-keys", "钥匙")).toBe("带的宾语");
    expect(role("day-off", "a day off")).toBe("take 的宾语");
    expect(role("allergic", "peanuts")).toBe("to 的宾语");
    expect(role("get-to-station", "Excuse me")).toBe("礼貌用语");
  });
  it("leaves no two objects side by side on one level", () => {
    for (const [id, item] of all) {
      for (const parts of [item.chineseSegments, item.englishSegments])
        for (const part of parts) {
          if (INNER.includes(part.role))
            expect(part.phrase, `${id}: ${part.text}`).toBeTruthy();
        }
      const plain = new Map<string, string[]>();
      for (const part of [...item.chineseSegments, ...item.englishSegments])
        if (part.role === "宾语" && !part.phrase) {
          const key = part.id.slice(0, 2) + part.clause;
          plain.set(key, [...(plain.get(key) ?? []), part.text]);
        }
      for (const list of plain.values())
        expect(list.length, `${id}: ${list.join(" / ")}`).toBe(1);
    }
  });
  it("never shows the Chinese order as an English sentence", () => {
    for (const [id, item] of all)
      for (const { words, from } of ordersOf(item)) {
        expect(Boolean(from), id).toBe(words.length === 0);
        for (const word of words) expect(word).not.toMatch(/[.?!\s]/);
      }
    expect(ordersOf(openLesson("homework")!)[0].words).toEqual([
      "I",
      "homework",
      "finished",
    ]);
    expect(ordersOf(openLesson("busy")!)[0].from).toBe("You are busy today.");
  });
  it("says what it found, and what is the contrary of it", () => {
    const first = (query: string) => {
      const [hit] = findLessons(query);
      return hit && [hit.id, hit.via, hit.match];
    };
    expect(first("下雨")).toEqual(["if-rain", "", "contains"]);
    expect(first("发烧")).toEqual(["headache", "她发烧了。", "contains"]);
    expect(first("你今天忙吗")).toEqual(["busy", "", "same"]);
    expect(first("我想要一杯加冰的水")).toEqual([
      "no-sugar",
      "我想要一杯加冰的水。",
      "same",
    ]);
    expect(first("I love you")).toEqual(["love", "", "same"]);
    expect(first("allergic")![0]).toBe("allergic");
    expect(findLessons("点餐")).toHaveLength(5);
    for (const nothing of [
      "宇宙飞船",
      "",
      "？！",
      "zebra",
      "我把昨天借的两本书都还给小王了",
    ])
      expect(findLessons(nothing), nothing).toEqual([]);
    for (const [query, id] of [
      ["我不爱你", "love"],
      ["我弟弟比我矮", "taller"],
      ["我想要一杯加糖的咖啡", "no-sugar"],
      ["加糖的咖啡", "no-sugar"],
      ["我昨天没买书", "bought"],
    ]) {
      const [hit] = findLessons(query);
      expect([hit.id, hit.opposite], query).toEqual([id, true]);
      expect(hit.differs).toMatch(/^意思相反/);
    }
    expect(findLessons("我昨天买了两本书")[0].differs).toMatch(/数量/);
    expect(findLessons("会议改到下周四了")[0].differs).toMatch(/时间/);
    // Nothing that is another sentence stands there as if it were the translation.
    const [part] = foundSections("我不爱你");
    expect([part.title, part.note]).toEqual([
      "结构相近的句子",
      expect.stringMatching(/没有收录.*不能当成它的英文/),
    ]);
    expect(foundSections("我爱你")[0].title).toBe("就是这一句");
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
    expect(detail.ids).toEqual([]);
    expect(detail.relations).toEqual([
      expect.objectContaining({
        kind: "structure",
        label: "结构对应，不是一个词对一个词",
        others: "Are … you",
      }),
    ]);
    expect(detail.relations[0].note).toMatch(/are 不是“吗”的翻译/);
    // And from the other side: no translation of 吗, but something English has to add.
    const are = detailOf(busy, "en1")!;
    expect(are.ids).toEqual([]);
    expect(are.relations.map(({ label }) => label)).toEqual([
      "结构对应，不是一个词对一个词",
      "英语要补上，中文里没有对应的词",
    ]);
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
