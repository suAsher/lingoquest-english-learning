/**
 * What a tapped word means in its line. The word list gives one common meaning per word, which
 * misleads where the dialogue uses another: "willing" is not "will", and "I left it at your
 * door" is not about the left side. The course glossary comes first, then the uses below.
 */
import { normalizeWord, tokenize } from "../reader/text";
import {
  isSavedAs,
  removeFromBook,
  savedMeanings,
  saveToBook,
} from "../vocab/engine";
import type { SavedAs, VocabState } from "../vocab/types";
import { shortForm } from "./contractions";
import lineUses from "./line-uses.json" with { type: "json" };
import { sameLexeme } from "./forms";
import { phraseTokens, type PhraseEntry } from "./phrases";
import { soundAt } from "./sounds";
import { applyListenEvent, episodeReviews, removeWordReviews } from "./state";
import type { ListenEpisode, ListenReview, ListenState } from "./types";

export interface Meaning extends PhraseEntry {
  /** The dictionary word to show and save. `null` when the list has no fitting one. */
  base?: string | null;
}

/** Consecutive words as spoken; `on` names those that carry the meaning (all by default). */
interface Use {
  say: string;
  zh: string;
  on?: string;
  term?: string;
  base?: string | null;
  /** An episode or series, where the same words mean something else elsewhere. */
  in?: string;
  /** Written in capitals, the word is another one: "He works in IT". */
  capitals?: true;
}

const special: Use[] = [
  {
    say: "it",
    zh: "信息技术；IT 部门",
    term: "IT",
    base: null,
    capitals: true,
  },
  // Forms that the word list files under a different word.
  { say: "willing", zh: "愿意的", base: null },
  { say: "provided we", on: "provided", zh: "只要；前提是" },
  { say: "found", zh: "找到；发现", base: "find" },
  { say: "found out", zh: "得知；发现", base: "find" },
  { say: "rose", zh: "上升；增加", base: "rise" },
  { say: "tired", zh: "疲倦的；累的" },
  { say: "excited", zh: "兴奋的；激动的" },
  { say: "interested", zh: "感兴趣的" },
  { say: "worried", zh: "担心的" },
  { say: "amazing", zh: "令人惊叹的；很棒的" },
  { say: "boring", zh: "无聊的；乏味的" },
  { say: "bored", zh: "感到无聊的" },
  { say: "exhausted", zh: "筋疲力尽的" },
  { say: "broken", zh: "坏了的；断了的" },
  { say: "broke", zh: "坏了" },
  { say: "booking", zh: "预订" },
  { say: "bookings", zh: "预订（量）" },
  { say: "booked", zh: "预订了" },
  { say: "book the", on: "book", zh: "预订" },
  { say: "building the team", on: "building", zh: "组建" },
  { say: "building", zh: "大楼；建筑" },
  { say: "march", zh: "三月", term: "March", base: null, in: "career" },
  { say: "mark", zh: "马克（人名）", term: "Mark", base: null, in: "work" },
  { say: "mr hall", zh: "霍尔先生（人名）", term: "Mr Hall", base: null },
  { say: "professor hill", zh: "希尔教授（人名）", base: null },
  // Words with another meaning in this line.
  { say: "left it", on: "left", zh: "留下；落下", base: "leave" },
  { say: "two left", on: "left", zh: "剩下的", base: "leave" },
  { say: "keep reading", on: "keep", zh: "不停地（做）" },
  { say: "keep talking", on: "keep", zh: "继续（做）" },
  { say: "keep getting", on: "keep", zh: "不停地（变得）" },
  { say: "keep staying", on: "keep", zh: "总是（做）" },
  { say: "keep saying", on: "keep", zh: "总是（说）" },
  { say: "keeps loading", on: "keeps", zh: "一直（在做）" },
  { say: "kept finding", on: "kept", zh: "不断地（做）" },
  { say: "keep to the right", on: "keep to", zh: "靠…行驶" },
  { say: "deal", zh: "一言为定；成交" },
  { say: "deal with", zh: "应付；处理" },
  { say: "a huge deal", on: "deal", zh: "（重要的）大事" },
  { say: "fair point", zh: "有道理的看法" },
  { say: "fair question", zh: "合理的问题" },
  { say: "fair enough", zh: "有道理；说得过去" },
  { say: "that's fair", on: "fair", zh: "有道理的" },
  { say: "to be fair", zh: "说句公道话" },
  { say: "runs all", on: "runs", zh: "负责；管理" },
  { say: "runs a small shop", on: "runs", zh: "经营" },
  { say: "running the project", on: "running", zh: "负责；管理" },
  { say: "run my own", on: "run", zh: "经营" },
  { say: "run it", on: "run", zh: "运行（程序）" },
  { say: "run the test", on: "run", zh: "运行（测试）" },
  { say: "an hour to run", on: "run", zh: "运行（程序）" },
  { say: "far too", on: "far", zh: "实在；太过" },
  { say: "far more", on: "far", zh: "…得多" },
  { say: "got this far", zh: "走到这一步" },
  { say: "still fixed", on: "fixed", zh: "确定不变的" },
  { say: "hit march", zh: "赶上三月（的时间）", on: "hit" },
  { say: "so straight with me", on: "straight", zh: "坦率的；直言不讳的" },
  { say: "straight with me", on: "straight", zh: "坦率的；直言不讳的" },
  { say: "cut our budget", on: "cut", zh: "削减" },
  { say: "cut the tablet", on: "cut", zh: "砍掉；取消" },
  { say: "cut bus routes", on: "cut", zh: "削减" },
  { say: "pushed hard for", zh: "极力争取", term: "push hard for" },
  { say: "upsetting", zh: "惹…不高兴" },
  { say: "around may", on: "around", zh: "大约" },
  { say: "deliver", zh: "交付；完成" },
  { say: "send it round", zh: "发给大家", term: "send round" },
  { say: "sits", zh: "位于", in: "career-6" },
  { say: "heavy traffic", zh: "很大的访问量" },
  { say: "once i've", on: "once", zh: "一旦；等…之后" },
  { say: "once you know", on: "once", zh: "一旦；等…之后" },
  { say: "head of finance", zh: "财务主管" },
  { say: "longer term", zh: "从更长远来看" },
  { say: "one area to", on: "area", zh: "方面" },
  { say: "lost when", on: "lost", zh: "迷路的" },
  { say: "get lost", zh: "迷路" },
  { say: "was lost", on: "lost", zh: "迷路的" },
  { say: "as lost as", on: "lost", zh: "迷茫的" },
  { say: "saved you a seat", on: "saved", zh: "留；占（座位）" },
  { say: "earned it", zh: "应得的", term: "earn it" },
  { say: "loads of", zh: "许多" },
  { say: "coach loads of", zh: "一车又一车的" },
  { say: "love get up", on: "love", zh: "亲爱的（称呼）" },
  { say: "hello love", on: "love", zh: "亲爱的（称呼）" },
  { say: "ringing", zh: "（电话）正在响铃" },
  { say: "raised twice", on: "raised", zh: "筹集" },
  { say: "fun run", zh: "趣味跑" },
  { say: "the heat", on: "heat", zh: "火候；火力" },
  { say: "took ages", zh: "花了很长时间", term: "take ages" },
  { say: "focused work", on: "focused", zh: "专注的" },
  { say: "under the name", zh: "用…的名字（登记）" },
  { say: "wouldn't hurt", zh: "不妨；没有坏处" },
  { say: "meant to be", zh: "本来是；应该是" },
  { say: "nice shot", zh: "好球" },
  // Fixed expressions that the course glossary does not list.
  { say: "of course", zh: "当然" },
  { say: "let's", zh: "我们…吧", base: "let" },
  { say: "oh dear", zh: "哎呀；天哪" },
  { say: "excuse me", zh: "打扰一下；请问" },
  { say: "never mind", zh: "没关系；算了" },
  { say: "you're welcome", zh: "不客气" },
  { say: "go ahead", zh: "请便；开始吧" },
  { say: "hang on", zh: "等一下" },
  { say: "at the moment", zh: "目前；现在" },
  { say: "as soon as", zh: "一…就…" },
  { say: "in that case", zh: "那样的话" },
  { say: "apart from", zh: "除了" },
  { say: "by the way", zh: "顺便说一下" },
  { say: "on the other hand", zh: "另一方面" },
  { say: "makes sense", zh: "有道理；说得通", term: "make sense" },
  { say: "keep that in mind", zh: "记住这一点" },
  { say: "take care of", zh: "负责；照顾" },
  { say: "care about", zh: "在意；在乎" },
  { say: "no wonder", zh: "难怪" },
  { say: "worn out", zh: "疲惫不堪的" },
  { say: "used to feel", on: "used to", zh: "过去常常；以前" },
  { say: "used to be", on: "used to", zh: "过去；以前" },
  { say: "calmed down", zh: "平静下来；缓和", term: "calm down" },
  { say: "drink to", zh: "为…干杯" },
  { say: "office hours", zh: "（教授的）答疑时间" },
  { say: "pick up a car", on: "pick up", zh: "取（车）" },
  { say: "pick things up", on: "pick up", zh: "（慢慢）学会" },
  { say: "turn off", zh: "关掉" },
  { say: "turned off", zh: "关掉", term: "turn off" },
  {
    say: "turning the box off",
    on: "turning off",
    zh: "关掉",
    term: "turn off",
  },
  {
    say: "turning this laptop off",
    on: "turning off",
    zh: "关掉",
    term: "turn off",
  },
  {
    say: "turning your camera off",
    on: "turning off",
    zh: "关掉",
    term: "turn off",
  },
  { say: "turn down", zh: "调小；调低" },
  { say: "set up a call", on: "set up", zh: "安排" },
  { say: "work for me", on: "work", zh: "合适；方便" },
];

/** In the texts the words above are found too. These are the lines where they mean something else. */
const inTexts: Use[] = [
  { say: "two weeks left", on: "left", zh: "剩下的", base: "leave" },
  { say: "seconds left", on: "left", zh: "剩下的", base: "leave" },
  { say: "before we left", on: "left", zh: "离开", base: "leave" },
  { say: "close to the", on: "close to", zh: "离…很近", term: "close to" },
  { say: "later", zh: "之后；后来" },
  ...["takes about", "takes time", "took about", "take about"].map((say) => ({
    say,
    on: say.split(" ")[0],
    zh: "花费（时间）",
    base: "take",
  })),
  { say: "take me an hour", on: "take", zh: "花费（时间）" },
  { say: "long it took", on: "took", zh: "花费（时间）", base: "take" },
  { say: "comes from", zh: "来自", term: "come from" },
  {
    say: "take a quick shower",
    on: "take shower",
    zh: "洗澡",
    term: "take a shower",
  },
  { say: "around nine", on: "around", zh: "大约" },
  { say: "was light", on: "light", zh: "轻的" },
  { say: "a light mixture", on: "light", zh: "轻的" },
  { say: "set of stairs", on: "set of", zh: "一段（楼梯）", term: "set of" },
  { say: "strawberries do well", on: "do well", zh: "长得好；表现好" },
  { say: "dries the leaves", on: "leaves", zh: "叶子", base: null },
  { say: "break young plants", on: "break", zh: "折断" },
  { say: "rain runs", on: "runs", zh: "流；流动" },
  { say: "face a problem", on: "face", zh: "面对" },
  { say: "stopping point", zh: "停下来的地方" },
  { say: "one point behind", on: "point", zh: "分；得分" },
  { say: "nine points", on: "points", zh: "分；得分" },
  { say: "that shot", on: "shot", zh: "投篮" },
  { say: "one shot", on: "shot", zh: "投篮" },
  { say: "stood still", on: "still", zh: "一动不动地" },
  { say: "since the judges", on: "since", zh: "因为；既然" },
  { say: "gone wrong", zh: "出错", term: "go wrong" },
  { say: "got to work", zh: "开始干活", term: "get to work" },
  { say: "we cannot keep", on: "keep", zh: "遵守；兑现" },
  { say: "result will last", on: "last", zh: "持续；维持" },
  { say: "move our", on: "move", zh: "改（时间）" },
  { say: "i turned seventeen", on: "turned", zh: "满（…岁）" },
  { say: "my pay", on: "pay", zh: "工资" },
  { say: "sound cold", on: "cold", zh: "冷淡的" },
  {
    say: "new part",
    on: "part",
    zh: "（城市的）一片地方；部分",
    in: "asking-the-way",
  },
  {
    say: "going to sleep",
    zh: "去睡觉；入睡",
    term: "go to sleep",
    in: "school-five-more-minutes",
  },
  {
    say: "got it late",
    on: "got",
    zh: "拿到；收到",
    base: "get",
    in: "school-saying-no",
  },
];

/** The rest was collected by reading every line of all series against the word list. */
const uses: Use[] = [...special, ...inTexts, ...(lineUses as Use[])];

const wordsOf = (text: string) =>
  tokenize(text).map((token) => normalizeWord(token.text));

const listed = uses.map((use) => {
  const say = wordsOf(use.say);
  const on = use.on ? wordsOf(use.on) : say;
  // Positions inside the spoken words that open this meaning.
  let from = 0;
  const at = on.map((word) => {
    const index = say.indexOf(word, from);
    if (index < 0) throw new Error(`"${use.on}" is not in "${use.say}"`);
    from = index + 1;
    return index;
  });
  const meaning: Meaning = {
    term: use.term ?? use.on ?? use.say,
    zh: use.zh,
    ...(use.base === undefined ? {} : { base: use.base }),
  };
  return { ...use, say, at, meaning };
});

/** The uses above that never occur in the given lines, so that tests can catch stale ones. */
export function unusedSenses(lines: { id: string; en: string }[]): string[] {
  const seen = new Set(
    lines.flatMap(({ id, en }) => [...lineMeanings(id, en, []).values()]),
  );
  return listed
    .filter((use) => !seen.has(use.meaning))
    .map((use) => use.say.join(" "));
}

export interface WordCard {
  /** The sound here, without slashes. Empty when it is not known. */
  ipa: string;
  /** What kind of word it is here, where that decides the sound or the meaning. */
  pos: string;
  /** The recording of the word list is this very word. */
  speaks: boolean;
  /** The entry it is a form of: "leave" for "left". */
  root: string;
}
/**
 * What may be said about one tapped word besides its meaning. "Bookings" is an entry of its own:
 * the "book" of the word list is something to read, and sounds otherwise.
 */
export function wordCard(
  line: string,
  at: number,
  meaning: Meaning | null,
  word: { word: string; ipa: string } | null,
): WordCard {
  const token = tokenize(line)[at].text.toLowerCase().replace(/’/g, "'");
  const sound = soundAt(line, at);
  const entry = word?.word.toLowerCase() ?? "";
  const inflected =
    Boolean(entry) && entry !== token && sameLexeme(token, entry);
  // With a meaning of its own, a word in "-ing" or "-ed" is no mere form: "building", "tired".
  const derived =
    Boolean(meaning && !/\s/.test(meaning.term)) &&
    (meaning!.base === null ||
      (meaning!.base === undefined &&
        /(?:ings?|ed|en|er)$/.test(token) &&
        token.replace(/s$/, "") !== entry));
  const own = !derived;
  const root = inflected && own ? word!.word : "";
  if (sound)
    return { ...sound, speaks: false, root: root === entry ? root : "" };
  const same = entry === token || entry === meaning?.term.toLowerCase();
  return word && (same || root)
    ? { ipa: word.ipa, pos: "", speaks: true, root }
    : { ipa: "", pos: "", speaks: false, root: "" };
}

/** The meaning for each token of the line that has one. Longer matches win. */
export function lineMeanings(
  id: string,
  line: string,
  glossary: readonly PhraseEntry[],
): Map<number, Meaning> {
  const words = wordsOf(line);
  const spoken = tokenize(line).map(({ text }) => text);
  const result = new Map<number, Meaning>(phraseTokens(line, glossary));
  const size = new Map<Meaning, number>();
  for (const meaning of result.values())
    size.set(meaning, (size.get(meaning) ?? 0) + 1);
  const matches = listed
    .filter((use) => !use.in || use.in === id || id.startsWith(`${use.in}-`))
    .flatMap((use) =>
      words.flatMap((_, start) =>
        use.say.every(
          (word, i) =>
            words[start + i] === word &&
            (!use.capitals || spoken[start + i] === word.toUpperCase()),
        )
          ? [{ use, tokens: use.at.map((i) => start + i) }]
          : [],
      ),
    )
    .sort((a, b) => b.use.say.length - a.use.say.length);
  const taken = new Set<number>();
  for (const { use, tokens } of matches) {
    // A course phrase of several words explains more than a single word here.
    if (
      tokens.some((at) => taken.has(at) || (size.get(result.get(at)!) ?? 0) > 1)
    )
      continue;
    for (const at of tokens) {
      taken.add(at);
      result.set(at, use.meaning);
    }
  }
  // "I'd" is not "I". What the course says about it comes first.
  const low = spoken.map((word) => word.toLowerCase());
  for (const [at, word] of spoken.entries()) {
    if (result.has(at)) continue;
    const short = shortForm(word, low.slice(at + 1, at + 4));
    if (short) result.set(at, { base: null, ...short });
    const name = word.replace(/['’]s$/, "");
    const zh = CALENDAR.get(name);
    if (zh && !(at === 0 && ALSO_VERBS.test(name)))
      result.set(at, { base: null, term: name, zh });
  }
  return result;
}

/** Written with a capital, and no names: "Friday", "in June". The word list has none of them. */
const CALENDAR = new Map(
  [
    [
      "Monday Tuesday Wednesday Thursday Friday Saturday Sunday",
      "星期",
      "一二三四五六日",
    ],
    [
      "January February March April May June July August September October November December",
      "",
      "一 二 三 四 五 六 七 八 九 十 十一 十二",
    ],
  ].flatMap(([names, before, numbers]) => {
    const list = numbers.includes(" ") ? numbers.split(" ") : [...numbers];
    return names.split(" ").flatMap((name, i): [string, string][] => {
      const zh = before ? before + list[i] : `${list[i]}月`;
      return before
        ? [
            [name, zh],
            [`${name}s`, `每个${zh}`],
          ]
        : [[name, zh]];
    });
  }),
);
/** At the start of a sentence "May" asks and "March" walks. */
const ALSO_VERBS = /^(?:May|March)$/;

export interface SavedWord {
  rank: number;
}

/**
 * The one dictionary word a meaning is saved under, whichever of its words was tapped: the
 * rarest one, so "held everything up" is kept once, under "hold".
 */
export function savedWord<T extends SavedWord>(
  line: string,
  meanings: Map<number, Meaning>,
  at: number,
  find: (word: string) => T | null,
): T | null {
  const tokens = tokenize(line);
  const meaning = meanings.get(at);
  if (!meaning) return find(tokens[at].text);
  if (meaning.base === null) return null;
  if (meaning.base) return find(meaning.base);
  return tokens.reduce<T | null>((best, token, index) => {
    if (meanings.get(index) !== meaning) return best;
    const word = find(token.text);
    return word && (!best || word.rank > best.rank) ? word : best;
  }, null);
}

export const NOT_LISTED = "词表未收录，对照原句理解";
const NAME = /名）|（姓氏）/;

export interface Savable<T> {
  /** The dictionary word that carries the reminder. */
  word: T;
  as: SavedAs | null;
  /** The word is only a hook: what was tapped is not in the word list itself. */
  loose: boolean;
}

/**
 * How a tapped word can be saved. One the word list lacks is kept by its sentence, filed under
 * the rarest listed word of the line. Names are not worth a reminder: null.
 */
export function savable<T extends SavedWord>(
  line: string,
  meanings: Map<number, Meaning>,
  at: number,
  find: (word: string) => T | null,
): Savable<T> | null {
  const meaning = meanings.get(at) ?? null;
  const word = savedWord(line, meanings, at, find);
  if (word)
    return {
      word,
      as: meaning && { term: meaning.term, zh: meaning.zh },
      loose: false,
    };
  const tokens = tokenize(line);
  const { text, start } = tokens[at];
  const inside = !/(?:^|[.!?]["”’]?\s*)$/.test(line.slice(0, start));
  if (meaning ? NAME.test(meaning.zh) : inside && /^[A-Z]/.test(text))
    return null;
  const hook = tokens.reduce<T | null>((best, token) => {
    const listed = find(token.text);
    return listed && (!best || listed.rank > best.rank) ? listed : best;
  }, null);
  return (
    hook && {
      word: hook,
      as: {
        term: meaning?.term ?? text.toLowerCase(),
        zh: meaning?.zh ?? NOT_LISTED,
      },
      loose: true,
    }
  );
}

/** What a word saved from this line meant there. Also covers words saved before 0.30. */
export function savedMeaning(
  line: string,
  meanings: Map<number, Meaning>,
  saved: { index: number; label: string; plain?: boolean },
  find: (word: string) => SavedWord | null,
): Meaning | null {
  if (saved.plain) return null;
  const byTerm = [...meanings.values()].find(
    (meaning) => meaning.term === saved.label,
  );
  if (byTerm) return byTerm;
  // Saved by its sentence, because the word list does not have it.
  if (
    !find(saved.label) &&
    tokenize(line).some(({ text }) => text.toLowerCase() === saved.label)
  )
    return { term: saved.label, zh: NOT_LISTED };
  const at = tokenize(line).findIndex(
    (token, index) =>
      meanings.has(index) && find(token.text)?.rank === saved.index,
  );
  return at < 0 ? null : (meanings.get(at) ?? null);
}

/** One word saved from inside a phrase, and the entry it belongs to. */
export interface PhraseMerge {
  from: number;
  label: string;
  to: number;
  term: string;
  zh: string;
  line: number;
}

/**
 * Before 0.30 each word of a phrase was saved on its own, and a word whose meaning here was not
 * yet described kept the common one. Finds the entries of an episode whose line shows what was
 * meant. Words chosen on purpose and unclear ones are left alone.
 */
export function phraseMerges(
  id: string,
  episode: Pick<ListenEpisode, "lines" | "glossary">,
  reviews: readonly ListenReview[],
  find: (word: string) => SavedWord | null,
  vocab?: VocabState,
): PhraseMerge[] {
  return reviews.flatMap((review) => {
    const { kind, index, label, line, plain } = review;
    const text = line === undefined ? undefined : episode.lines[line]?.en;
    if (kind !== "word" || plain || line === undefined || !text) return [];
    const meanings = lineMeanings(id, text, episode.glossary);
    const meaning = savedMeaning(text, meanings, review, find);
    const at = [...meanings].find(([, item]) => item === meaning)?.[0];
    if (!meaning || at === undefined) return [];
    const word = savedWord(text, meanings, at, find);
    // A single word is only looked at again when the book still has just its common meaning.
    const settled = /\s/.test(meaning.term)
      ? meaning.term === label
      : !word ||
        !isSavedAs(vocab, index) ||
        isSavedAs(vocab, word.rank, meaning);
    if (settled) return [];
    return word
      ? [
          {
            from: index,
            label,
            to: word.rank,
            term: meaning.term,
            zh: meaning.zh,
            line,
          },
        ]
      : [];
  });
}

/** Removes one saved meaning together with its waiting sentence, and leaves the others. */
export function removeSaved<
  T extends { vocab?: VocabState; listen?: ListenState },
>(record: T, rank: number, as?: SavedAs | null): T {
  if (!record.vocab) return record;
  const vocab = removeFromBook(record.vocab, rank, as);
  const phrases = savedMeanings(vocab, rank).map((item) => item?.term);
  return {
    ...record,
    vocab,
    ...(record.listen
      ? {
          listen: removeWordReviews(record.listen, rank, ({ label, plain }) =>
            as
              ? label === as.term && !plain
              : Boolean(plain) || !phrases.includes(label),
          ),
        }
      : {}),
  };
}

/** Replaces the single words by their phrase and keeps the earliest date. */
export function applyPhraseMerges<
  T extends { vocab?: VocabState; listen?: ListenState },
>(record: T, id: string, merges: readonly PhraseMerge[], now?: string): T {
  return merges.reduce<T>((latest, merge) => {
    const waiting = episodeReviews(id, latest.listen?.episodes[id]);
    const old = waiting.find(
      (item) =>
        item.kind === "word" &&
        item.index === merge.from &&
        item.label === merge.label &&
        !item.plain,
    );
    if (!old || !latest.vocab) return latest;
    const same = waiting.find(
      (item) => item.index === merge.to && item.label === merge.term,
    );
    let listen = removeWordReviews(
      latest.listen,
      merge.from,
      (item) => item.label === old.label && !item.plain,
    );
    // The word stays when something else still needs it.
    const needed =
      latest.vocab.bookDue?.[merge.from] !== undefined ||
      Object.entries(listen?.episodes ?? {}).some(([key, entry]) =>
        episodeReviews(key, entry).some(
          (item) =>
            item.kind === "word" &&
            item.index === merge.from &&
            item.label === merge.label,
        ),
      );
    listen = applyListenEvent(
      listen,
      {
        type: "review",
        kind: "word",
        id,
        index: merge.to,
        label: merge.term,
        line: merge.line,
        due: same && same.due < old.due ? same.due : old.due,
      },
      now,
    );
    const vocab = saveToBook(
      needed ? latest.vocab : removeFromBook(latest.vocab, merge.from),
      merge.to,
      { term: merge.term, zh: merge.zh },
      undefined,
      `${id}:${merge.line}`,
    );
    return { ...latest, vocab, listen };
  }, record);
}
