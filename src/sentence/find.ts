/**
 * Looks a sentence up among the prepared ones. What is found is another sentence unless it is the
 * very same, so each result says how near it is and what it says differently: to a beginner
 * "I love you" under "我不爱你" would look like the translation.
 */
import { lessons, searched, type Lesson } from "./library";

export interface FoundLesson extends Lesson {
  /** The sentence of its practice that was found, when the lesson itself is another one. */
  via: string;
  match: "same" | "contains" | "similar";
  /** "意思相反：你写的是否定，这句是肯定" */
  differs: string;
  opposite: boolean;
}

const letters = (text: string) => [
  ...text.replace(/[\p{P}\p{S}\s]/gu, "").toLowerCase(),
];
/** In nearly every sentence, so they say little about which one is meant. */
const COMMON = new Set("我你他她它们的了吗呢吧是不没有在很都这那个一");

/** "有没有" asks and "不好意思" is a phrase: neither says no. "差点没赶上" is "差点错过". */
const NO_DENIAL =
  /(.)[不没]\1|有没有|不好意思|对不起|不客气|不过|不但|不仅|不错|不同|差点没|要不是/g;
const denials = (text: string) =>
  text.replace(NO_DENIAL, "").match(/[不没别未无]/g)?.length ?? 0;

const OPPOSITES =
  "高/矮 高/低 大/小 多/少 长/短 快/慢 早/晚 贵/便宜 冷/热 新/旧 好/坏 难/容易 难/简单 胖/瘦 远/近 开/关 买/卖 来/走 进/出 借/还 忘/记得 喜欢/讨厌 安静/吵 干净/脏 轻/重 前/后 上/下 开始/结束 到/离开 哥哥/弟弟 姐姐/妹妹 男/女 白天/晚上 加/减 增加/减少 同意/反对 成功/失败 赢/输 饿/饱 强/弱 真/假"
    .split(" ")
    .map((pair) => pair.split("/"));
/** Another person or place, not the contrary. */
const SWAPPED = new Set(["哥哥", "姐姐", "男", "上", "前"]);
/** Words in which such a character means something else. */
const FIXED =
  /早上|晚上|早饭|晚饭|早点|晚点|大家|多久|多少|好久|好像|好吗|上班|下班|上周|下周|上午|下午|上车|下车|上海|下雨|一下|以前|以后|开会|开车|还没|还是|还在|还有|听好|刚好|最好|重要|关于|高兴|小时|打开|开心|开饭|来得及|后来|走路|出来|出去|进来|进去|回来/g;
function opposite(a: string, b: string): string {
  const [one, other] = [a.replace(FIXED, " "), b.replace(FIXED, " ")];
  for (const [x, y] of OPPOSITES)
    for (const [mine, theirs] of [
      [x, y],
      [y, x],
    ])
      if (
        one.includes(mine) &&
        !one.includes(theirs) &&
        other.includes(theirs) &&
        !other.includes(mine)
      )
        return `${SWAPPED.has(x) ? "意思不同" : "意思相反"}：你写的是“${mine}”，这句是“${theirs}”`;
  return "";
}

const WEEK = /(?:上|下|这)?(?:周|星期|礼拜)[一二三四五六日天末]?/g;
const TIMES =
  /(?:上|下|这)?(?:周|星期|礼拜)[一二三四五六日天末]?|大?[前昨今明后]天|[去今明]年|早上|上午|中午|下午|晚上|以前|现在|刚才/g;
const AMOUNTS =
  /(?:\d+|[零一二两三四五六七八九十百千万半]+)(?=[天年月周个杯本件双次遍碗张条只块元号点岁人位份页句分小])/g;
const all = (text: string, pattern: RegExp) => [
  ...new Set(text.match(pattern) ?? []),
];
const other = (a: string[], b: string[]) =>
  a.length > 0 &&
  b.length > 0 &&
  !(a.every((x) => b.includes(x)) && b.every((x) => a.includes(x)));
const PERSON =
  /^(?:我们|你们|他们|她们|咱们|我|你|他|她|它)(?!的|弟|哥|姐|妹|爸|妈|家)/;
const ASKS =
  /吗|呢$|什么|谁|哪|怎么|为什么|多少|多久|几[点个]|(.)[不没]\1|有没有/;

/** What the found sentence says that the typed one does not. */
function difference(typed: string, zh: string) {
  const against =
    denials(typed) % 2 !== denials(zh) % 2
      ? denials(typed) % 2
        ? "意思相反：你写的是否定，这句是肯定"
        : "意思相反：你写的是肯定，这句是否定"
      : opposite(typed, zh);
  if (against) return { opposite: true, differs: against };
  const notes: string[] = [];
  const times = (text: string) => all(text, TIMES).sort().join();
  if (times(typed) !== times(zh)) notes.push("时间");
  const amounts = (text: string) =>
    all(text.replace(WEEK, "").replace(/一[下点起直样定些]/g, ""), AMOUNTS);
  if (other(amounts(typed), amounts(zh))) notes.push("数量");
  const [who, whose] = [PERSON.exec(typed)?.[0], PERSON.exec(zh)?.[0]];
  if (who && whose && who !== whose) notes.push("说的人");
  if (ASKS.test(typed) !== ASKS.test(zh)) notes.push("问句和陈述句");
  return {
    opposite: false,
    differs: notes.length ? `${notes.join("、")}不一样` : "",
  };
}

const RANK = { same: 0, contains: 1, similar: 2 };
/** Prepared sentences that share what was typed, the closest first, each lesson once. */
export function findLessons(query: string, most = 8): FoundLesson[] {
  const typed = letters(query);
  const line = typed.join("");
  const telling = typed.filter((char) => !COMMON.has(char));
  const wanted = [...new Set(telling.length ? telling : typed)];
  if (!wanted.length) return [];
  const english = /^[a-z0-9' ,.?!]{2,}$/i.test(query.trim());
  const words = ` ${query
    .trim()
    .toLowerCase()
    .replace(/[,.?!]/g, "")}`;
  const hits = searched
    .map((item) => {
      if (english) {
        const own = ` ${item.en.toLowerCase().replace(/[,.?!]/g, "")}`;
        const match = own === words ? "same" : "contains";
        return {
          ...item,
          match: match as FoundLesson["match"],
          score: own.includes(words) ? 1 : 0,
          opposite: false,
          differs: "",
        };
      }
      const own = letters(item.zh);
      const text = own.join("");
      if (text === line)
        return {
          ...item,
          match: "same" as const,
          score: 9,
          opposite: false,
          differs: "",
        };
      const at = text.indexOf(line);
      if (at >= 0 && typed.length > 1) {
        // "加糖的咖啡" stands in "不加糖的咖啡" and means the opposite.
        const denied = /[不没别]/.test(text[at - 1] ?? "");
        return {
          ...item,
          match: "contains" as const,
          score: 2,
          opposite: denied,
          differs: denied ? "意思相反：这句是否定" : "",
        };
      }
      const share =
        wanted.filter((char) => own.includes(char)).length / wanted.length;
      // A short word has to be there as a whole. Two characters that also stand together there
      // are far more likely the same word.
      const pairs = typed
        .slice(1)
        .filter((char, i) => text.includes(typed[i] + char)).length;
      const apart = difference(line, text);
      return {
        ...item,
        match: "similar" as const,
        ...apart,
        score:
          // Turned round and about something else as well, it helps nobody.
          share < (wanted.length < 3 ? 1 : apart.opposite ? 0.6 : 0.5)
            ? 0
            : share +
              pairs / Math.max(1, typed.length - 1) -
              (apart.opposite ? 0.5 : apart.differs ? 0.1 : 0),
      };
    })
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        RANK[a.match] - RANK[b.match] ||
        b.score - a.score ||
        a.via.length - b.via.length,
    );
  const found = new Map<string, FoundLesson>();
  for (const { id, via, match, differs, opposite: turned } of hits)
    if (!found.has(id) && found.size < most)
      found.set(id, {
        ...lessons.find((item) => item.id === id)!,
        via,
        match,
        differs,
        opposite: turned,
      });
  // "点餐" names a situation rather than a word in a sentence.
  if (!found.size && typed.length > 1)
    return lessons
      .filter(({ group }) => group.includes(line))
      .map((item) => ({
        ...item,
        via: "",
        match: "contains",
        differs: "",
        opposite: false,
      }));
  return [...found.values()];
}

/** The results under headings that say what they are, and what they are not. */
export function foundSections(query: string) {
  const found = findLessons(query);
  const typed = query.trim();
  const named =
    found.length > 0 && found.every(({ group }) => group.includes(typed));
  const section = (
    match: FoundLesson["match"],
    title: string,
    note: string,
  ) => ({ title, note, items: found.filter((item) => item.match === match) });
  const exact = found.some(({ match }) => match === "same");
  return [
    section("same", "就是这一句", ""),
    section(
      "contains",
      named ? `场景里有「${typed}」` : `句子里有「${typed}」`,
      "",
    ),
    section(
      "similar",
      "结构相近的句子",
      exact
        ? "这些是别的句子，意思不一样。"
        : "没有收录你写的这一句。下面是别的句子，不能当成它的英文。",
    ),
  ].filter(({ items }) => items.length);
}
