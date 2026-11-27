import { expect, it } from "vitest";
import { getWordGuide, wordDictionaryUrl } from "./word-pronunciation";

const words = [
  "technical",
  "account",
  "manager",
  "opportunity",
  "customer",
  "internal",
  "experience",
  "valuable",
  "contribute",
  "colleague",
  "challenge",
  "familiar",
  "background",
  "excited",
  "comfortable",
];
it("provides sourced US references and original beginner hints for the bounded word set", () => {
  for (const word of words) {
    const guide = getWordGuide(word);
    expect(guide).toMatchObject({ lemma: word, accent: "US" });
    expect(guide?.ipa).toMatch(/^\/.+\/$/);
    expect(guide?.stress).toMatch(/[A-Z]/);
    expect(guide?.meaning).toBeTruthy();
    expect(guide?.tip).toBeTruthy();
    expect(guide?.sourceUrl).toBe(
      `https://dictionary.cambridge.org/pronunciation/english/${word}`,
    );
  }
  expect(getWordGuide(" Technical ")).toEqual(getWordGuide("technical"));
  expect(getWordGuide("TECHNICAL")?.stress).toBe("TECH-ni-cal");
});
it("marks derived plural forms explicitly rather than returning singular IPA silently", () => {
  for (const [plural, lemma] of [
    ["customers", "customer"],
    ["colleagues", "colleague"],
    ["challenges", "challenge"],
    ["backgrounds", "background"],
  ]) {
    const guide = getWordGuide(plural);
    expect(guide?.lemma).toBe(lemma);
    expect(guide?.formNote).toContain("复数");
    expect(guide?.ipa).not.toBe(getWordGuide(lemma)?.ipa);
  }
});
it("does not invent guides for names, acronyms or words outside the small collection", () => {
  for (const word of [
    "",
    "UnknownName",
    "GMI",
    "TAM",
    "constructor",
    "__proto__",
    "hello world",
  ])
    expect(getWordGuide(word)).toBeNull();
});
it("builds safe fixed-host dictionary links without interpreting a word as a URL", () => {
  expect(wordDictionaryUrl("Technical")).toBe(
    "https://dictionary.cambridge.org/dictionary/english/technical",
  );
  const malicious = new URL(
    wordDictionaryUrl("https://evil.example/?a=<script>"),
  );
  expect(malicious.origin).toBe("https://dictionary.cambridge.org");
  expect(malicious.search).toBe("");
  expect(wordDictionaryUrl("")).toBe("https://dictionary.cambridge.org/");
  expect(wordDictionaryUrl("x".repeat(101))).toBe(
    "https://dictionary.cambridge.org/",
  );
  expect(wordDictionaryUrl("I’m")).toContain("i%27m");
});
