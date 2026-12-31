import { describe, expect, it } from "vitest";
import { tokenize } from "../reader/text";
import { loadLookup } from "../vocab/lookup";
import { listenCatalog } from "./catalog";
import { createVocabState, savedMeanings, saveToBook } from "../vocab/engine";
import { applyListenEvent, episodeReviews, parseListenState } from "./state";
import type { ListenState } from "./types";
import {
  applyPhraseMerges,
  phraseMerges,
  lineMeanings,
  savedMeaning,
  savable,
  savedWord,
  unusedSenses,
} from "./senses";
import { readerPassages } from "../reader/content";
import { loadStory } from "./stories";

const stories = await Promise.all(
  listenCatalog.map((story) => loadStory(story.id)),
);
const find = await loadLookup();
const lines = stories.flatMap((story) =>
  story.episodes.flatMap((episode) =>
    episode.lines.map((line) => ({
      id: `${story.id}-${episode.n}`,
      en: line.en,
      glossary: episode.glossary,
    })),
  ),
);

/** Taps a word in the published line that contains `text`. */
function tap(text: string, word: string) {
  const line = lines.find((item) => item.en.includes(text))!;
  const meanings = lineMeanings(line.id, line.en, line.glossary);
  const from = line.en.indexOf(text);
  const at = tokenize(line.en).findIndex(
    (token) => token.start >= from && token.text === word,
  );
  return {
    meaning: meanings.get(at),
    saved: savedWord(line.en, meanings, at, find),
    line,
    meanings,
  };
}

describe("meanings in a dialogue line", () => {
  it("fits the words from the retest report", () => {
    expect(tap("Would you be willing", "willing").meaning?.zh).toBe("愿意的");
    expect(tap("provided we get", "provided").meaning?.zh).toBe("只要；前提是");
    expect(tap("still hit March", "hit").meaning?.zh).toContain("赶上三月");
    expect(tap("so straight with me", "straight").meaning?.zh).toContain(
      "坦率",
    );
    expect(tap("cutting corners", "corners").meaning?.term).toBe("cut corners");
  });
  it("gives the sense of the line, not the first one of the word list", () => {
    expect(tap("You must be Lin", "must").meaning?.zh).toBe("一定；想必");
    expect(tap("Then you must rest", "must").meaning).toBeUndefined();
    expect(tap("ones you must take", "must").meaning).toBeUndefined();
    expect(tap("bottles and cans", "cans").meaning?.zh).toContain("罐");
    expect(tap("Fine. But if it rains", "Fine").meaning?.zh).toBe("好吧；行");
  });
  it("tells IT the department from it the pronoun, also when it is saved", () => {
    const it = tap("He works in IT", "IT");
    expect(it.meaning?.zh).toContain("信息技术");
    expect(it.saved).toBeNull();
    const at = tokenize(it.line.en).findIndex(({ text }) => text === "IT");
    const kept = savable(it.line.en, it.meanings, at, find);
    expect(kept?.as?.term).toBe("IT");
    expect(kept?.word.rank).not.toBe(find("it")?.rank);
    expect(tap("Touch it here", "it").meaning?.zh ?? "它").toContain("它");
  });
  it("never shows a denied word as if it were said", () => {
    const denied = lines.flatMap((line) => {
      const meanings = lineMeanings(line.id, line.en, line.glossary);
      return tokenize(line.en).flatMap((token, at) =>
        /n['’]t$/i.test(token.text) && !meanings.get(at)
          ? [`${line.id}: ${token.text}`]
          : [],
      );
    });
    expect(denied).toEqual([]);
  });
  it("tells apart uses of the same word", () => {
    expect(tap("I left it at your", "left").meaning?.zh).toBe("留下；落下");
    expect(tap("I have two left", "left").meaning?.zh).toBe("剩下的");
    expect(tap("then turn left", "left").meaning).toBeUndefined();
    expect(tap("Found it! Someone", "Found").saved?.word).toBe("find");
    expect(tap("in the same building", "building").meaning?.zh).toContain(
      "大楼",
    );
  });
  it("explains great work, and names the tapped word inside a phrase", () => {
    expect(tap("great work on the content", "work").meaning?.zh).toBe(
      "做得好；干得漂亮",
    );
    const { line, meanings } = tap("from scratch", "scratch");
    const at = tokenize(line.en).findIndex(({ text }) => text === "scratch");
    expect(meanings.get(at)?.term).toBe("from scratch");
    expect(savable(line.en, new Map(), at, find)?.as?.term).toBe("scratch");
  });
  it("keeps a word the list lacks by its sentence, and no names", () => {
    const save = (text: string, word: string) => {
      const line = lines.find((item) => item.en.includes(text))!;
      const at = tokenize(line.en).findIndex(({ text }) => text === word);
      const meanings = lineMeanings(line.id, line.en, line.glossary);
      return { line, meanings, target: savable(line.en, meanings, at, find) };
    };
    const { line, meanings, target } = save("Would you be willing", "willing");
    expect(target).toMatchObject({
      loose: true,
      as: { term: "willing", zh: "愿意的" },
    });
    expect(
      savedMeaning(
        line.en,
        meanings,
        { index: target!.word.rank, label: "willing" },
        find,
      )?.zh,
    ).toBe("愿意的");
    expect(save("Would you be willing", "you").target).toMatchObject({
      loose: false,
    });
    // Every tapped word of every line can be saved, or is a name.
    const refused = new Set<string>();
    for (const { id, en, glossary } of lines) {
      const all = lineMeanings(id, en, glossary);
      tokenize(en).forEach(({ text }, at) => {
        const found = savable(en, all, at, find);
        if (!found) refused.add(text);
        else if (found.as) expect(found.as.zh.length).toBeLessThanOrEqual(80);
      });
    }
    expect([...refused].filter((word) => !/^[A-Z]/.test(word))).toEqual([]);
  });
  it("saves one phrase once, whichever of its words is tapped", () => {
    const held = tap("held everything up", "held");
    const up = tap("held everything up", "up");
    expect(held.meaning?.zh).toBe("拖延，耽误");
    expect(up.meaning).toBe(held.meaning);
    expect(held.saved?.word).toBe("hold");
    expect(up.saved?.word).toBe("hold");
  });
  it("offers no dictionary word where none fits", () => {
    expect(tap("Would you be willing", "willing").saved).toBeNull();
    expect(tap("everything", "everything").saved?.word).toBe("everything");
  });
  it("explains words saved before the phrase was kept", () => {
    const { line, meanings } = tap("held everything up", "held");
    for (const word of ["hold", "up"])
      expect(
        savedMeaning(
          line.en,
          meanings,
          { index: find(word)!.rank, label: word },
          find,
        )?.term,
      ).toBe("hold up");
    expect(
      savedMeaning(
        line.en,
        meanings,
        { index: find("payment")!.rank, label: "payment" },
        find,
      ),
    ).toBeNull();
  });
  it("gives everyday words the meaning they have in the line", () => {
    expect(tap("Tuesdays at ten work for me", "work").meaning?.zh).toBe(
      "合适；方便",
    );
    expect(tap("take these pills", "take").meaning?.zh).toContain("服用");
    expect(tap("I'll take three boxes", "take").meaning?.zh).toBe("买；要");
    expect(tap("Right, who's taking", "Right").meaning?.zh).not.toContain("右");
  });
  it("has no use that the published dialogues never say", () => {
    const texts = readerPassages.flatMap(({ id, sentences }) =>
      sentences.map(({ en }) => ({ id, en })),
    );
    expect(unusedSenses([...lines, ...texts])).toEqual([]);
  });
});

describe("entries saved word by word before 0.30", () => {
  const id = "career-1";
  const episode = stories.find((story) => story.id === "career")!.episodes[0];
  const line = episode.lines.findIndex((item) =>
    item.en.includes("held everything up"),
  );
  const saved = (word: string, due: string, more = {}) => ({
    type: "review" as const,
    kind: "word" as const,
    id,
    index: find(word)!.rank,
    label: word,
    line,
    due,
    ...more,
  });
  const record = (...events: ReturnType<typeof saved>[]) => ({
    vocab: events.reduce(
      (state, event) => saveToBook(state, event.index),
      createVocabState(),
    ),
    listen: events.reduce<ListenState | undefined>(
      (state, event) => applyListenEvent(state, event),
      undefined,
    ),
  });
  const merge = (before: ReturnType<typeof record>) => {
    const reviews = episodeReviews(id, before.listen?.episodes[id]);
    return applyPhraseMerges(
      before,
      id,
      phraseMerges(id, episode, reviews, find),
    );
  };
  const tasks = (after: ReturnType<typeof record>) =>
    episodeReviews(id, after.listen?.episodes[id]).map(({ label, due }) => [
      label,
      due,
    ]);

  it("become one phrase with the earliest date", () => {
    const after = merge(
      record(saved("hold", "2026-12-28"), saved("up", "2026-12-27")),
    );
    expect(tasks(after)).toEqual([["hold up", "2026-12-27"]]);
    expect(after.vocab.book).toEqual([find("hold")!.rank]);
    expect(savedMeanings(after.vocab, find("hold")!.rank)).toEqual([
      { term: "hold up", zh: "拖延，耽误" },
    ]);
    // Opening the episode again changes nothing.
    expect(merge(after)).toEqual(after);
  });
  it("stay when the word was chosen on purpose or is also learnt elsewhere", () => {
    const chosen = record(saved("hold", "2026-12-28", { plain: true }));
    expect(merge(chosen)).toEqual(chosen);
    const both = record(saved("hold", "2026-12-28"));
    both.vocab = {
      ...both.vocab,
      bookDue: { [find("hold")!.rank]: "2026-12-30" },
    };
    const after = merge(both);
    expect(savedMeanings(after.vocab, find("hold")!.rank)).toEqual([
      null,
      { term: "hold up", zh: "拖延，耽误" },
    ]);
  });
  it("replace a single word's common meaning once its use here is described", () => {
    const id = "career-3";
    const episode = stories.find((story) => story.id === "career")!.episodes[2];
    const line = episode.lines.findIndex(({ en }) =>
      en.includes("ten work for me"),
    );
    const { rank } = find("work")!;
    const task = {
      type: "review" as const,
      kind: "word" as const,
      id,
      index: rank,
      label: "work",
      line,
      due: "2026-12-29",
    };
    const before = {
      vocab: saveToBook(createVocabState(), rank),
      listen: applyListenEvent(undefined, task),
    };
    const run = (record: typeof before) =>
      applyPhraseMerges(
        record,
        id,
        phraseMerges(
          id,
          episode,
          episodeReviews(id, record.listen.episodes[id]),
          find,
          record.vocab,
        ),
      );
    const after = run(before);
    expect(savedMeanings(after.vocab, rank)).toEqual([
      { term: "work", zh: "合适；方便" },
    ]);
    expect(episodeReviews(id, after.listen.episodes[id])).toEqual([
      { kind: "word", id, index: rank, label: "work", line, due: "2026-12-29" },
    ]);
    expect(run(after)).toEqual(after);
    // Chosen as the plain word, it stays the plain word.
    const plain = {
      ...before,
      listen: applyListenEvent(undefined, { ...task, plain: true }),
    };
    expect(run(plain)).toEqual(plain);
  });
  it("can still be read by 0.30, which sees the first task", () => {
    const listen = applyListenEvent(
      applyListenEvent(undefined, saved("hold", "2026-12-28")),
      { ...saved("hold", "2026-12-28"), label: "hold up" },
    );
    const [stored] = listen.episodes[id].reviews!;
    expect(stored.label).toBe("hold");
    expect(stored.also).toEqual([
      { label: "hold up", due: "2026-12-28", line },
    ]);
    expect(parseListenState(JSON.parse(JSON.stringify(listen)))).toEqual(
      listen,
    );
  });
});
