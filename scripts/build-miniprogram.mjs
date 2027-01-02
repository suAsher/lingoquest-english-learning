/** Bundles the web app's own learning rules for the mini program, so both write identical records. */
import { build } from "esbuild";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stub = resolve(root, "miniprogram/.react-stub.js");
// Store the common path only once. Rebuild the exact readerAudio entries
// below, including glossary recordings. Fail if the exporter changes its URL.
const manifest = JSON.parse(
  readFileSync(resolve(root, "src/reader/audio-manifest.json"), "utf8"),
);
const narration = manifest.entries.map(({ text, id, url }) => {
  if (url !== `/media/reader/${id}.m4a`)
    throw new Error(`Unexpected reader audio path: ${url}`);
  return [text, id];
});
// Shared modules touch React only for a context object; the mini program never renders it.
writeFileSync(
  stub,
  "export const createContext=(v)=>({Provider:null,_v:v});export const useContext=(c)=>c._v;export const jsx=()=>null;export const jsxs=()=>null;export const Fragment=null;export default {createContext,useContext};\n",
);
/**
 * The older web units are here only so that their records can be read. Nothing shows them in the
 * mini program, so what is only shown is left out: sound, example and its translation.
 */
const unseenTexts = {
  name: "unseen-texts",
  setup(plugin) {
    plugin.onLoad(
      {
        filter:
          /src\/(?:path\/(?:week|stage)-[a-z]+|experience|feed\/content|practice\/content)\/[a-z-]+\.ts$/,
      },
      ({ path }) => ({
        loader: "ts",
        contents: readFileSync(path, "utf8").replace(
          /\b(phonetic|example|translation):(\s*)"(?:[^"\\]|\\.)*"/g,
          '$1:$2""',
        ),
      }),
    );
  },
};
/** No module here does anything by being loaded, so one that nothing is used from stays out. */
const pure = {
  name: "pure",
  setup(plugin) {
    plugin.onResolve({ filter: /^\.{1,2}\// }, async ({ path, ...rest }) =>
      rest.pluginData === "resolved"
        ? undefined
        : {
            ...(await plugin.resolve(path, {
              importer: rest.importer,
              resolveDir: rest.resolveDir,
              kind: rest.kind,
              pluginData: "resolved",
            })),
            sideEffects: false,
          },
    );
  },
};
mkdirSync(resolve(root, "miniprogram/lib"), { recursive: true });
const result = await build({
  stdin: {
    contents: [
      'export { parseProgress, serializeProgress, KNOWN_FIELDS } from "./src/learning/storage.ts";',
      'export { createInitialProgress, localDate } from "./src/learning/engine.ts";',
      'export { buildSession, moreWords, swapKnown, startFrom, DAILY_WORDS, introduce, markKnown, answer, distractors, needsContext, shuffled, createVocabState, bandStats, vocabBands, wordAudioUrl, exampleAudioUrl, dueRanks, MAX_BOOK, WORD_STAGES, wordStage, toggleBook, isSavedAs, saveToBook, removeFromBook, savedMeanings, savedCount, savedKey, reviewSaved, addDays, sessionQueue, requeueMiss, reviewPreview, sessionTally, scoreAnswer } from "./src/vocab/engine.ts";',
      'export { samplePlacement,scorePlacement,placementListening,placementSentences,sentenceTokens,loadDraftAnswers,draftAnswered,placementTotal,placementTextTotal,placementTextAnswered,placementLabel,readingOnly,switchToText,placementDraftKey } from "./src/vocab/placement-model.ts";',
      'export { recordPlacement } from "./src/vocab/state.ts";',
      'export { studyToday, doneToday, dueGroups, tomorrowNote } from "./src/study/today.ts";',
      'export { challengeTasks, CHALLENGE_GOAL, CHALLENGE_HINT, CHALLENGE_HINT_NOTICE, applyChallenge, nextChallenge, offerChallenge, challengeRecords, challengePair, tryText, alone, weekStart, challengeNote, challengeKept } from "./src/study/challenge.ts";',
      'export { ROUTE_TITLE, routeSteps, routeParts, applyRoute, sentencesShort, routeReport, nextRouteStep, routeNote, routeKept, routeResults } from "./src/study/route.ts";',
      'export { SHORT_TITLE, patternIndex, savedShort, openShort, shortNote, wordChoice, sentenceChoice } from "./src/study/short.ts";',
      'export { startLevels, findLevel, startEpisode, nextText } from "./src/study/start.ts";',
      'export { weekGoal, STAR_NOTE, KEEPSAKE_AT } from "./src/study/levels.ts";',
      'export { progressMoment } from "./src/study/moment.ts";',
      'export { RUSH_SECONDS, RUSH_MIN, RUSH_ROUND, rushWords, rushRound, rushAgain, rushOptions, rushStart, rushAnswer } from "./src/study/rush.ts";',
      'export { applyFocus } from "./src/study/causes.ts";',
      'export { suggestion } from "./src/study/suggest.ts";',
      'export { applyMonth, pickMonth, monthReport, monthNote } from "./src/study/month.ts";',
      'export { mapReport, mapNote } from "./src/study/map.ts";',
      'export { foxLine } from "./src/study/fox.ts";',
      'export { weekReport, WEEK_CHOICES } from "./src/study/week.ts";',
      'export { growthReport, growthNext, GROWTH_RANGES } from "./src/study/growth.ts";',
      'export { itemLine } from "./src/study/learned.ts";',
      'export { parseKept, isKept, keptTitle, keepAnswer, removeKept, allowKeeping, KEEP_NOTICE, KEPT_UNREADABLE } from "./src/study/kept.ts";',
      'export { FEEDBACK_KINDS, FEEDBACK_MAX, FEEDBACK_NOTICE, FEEDBACK_NO_WORDS, feedbackKind, feedbackStatus } from "./src/study/feedback.ts";',
      'export { applyEvidence, evidenceSlot, newAids, freshAids, answersShown, justShown, firstTryAlone, firstTryText, isCorrected, isRemembered, comesBack, drillResult, drillText, standingOf, undecided, STANDINGS } from "./src/learning/evidence.ts";',
      'export { addPracticeDay, applyStarterEvent, starterLesson, scenes } from "./src/study/starter.ts";',
      'export { applyReaderEvent, readerToday, wrongQuestions, begun, readingMark } from "./src/reader/state.ts";',
      'export { helpedQuestions } from "./src/reader/help.ts";',
      'export { optionOrder } from "./src/reader/order.ts";',
      'export { meaningMet } from "./src/reader/met.ts";',
      'export { findPassage, readerPassages, passageWords, isSchoolText } from "./src/reader/content.ts";',
      // The manifest lists each sentence and glossary term once, in this order. Repeating the
      // texts here would cost tens of kilobytes; a test compares the result with the manifest.
      `import { readerPassages as passages } from "./src/reader/content.ts";
       const lines = new Set(passages.flatMap((p) => [...p.sentences.map((s) => s.en), ...p.glossary.map((g) => g.term)]).map((t) => t.normalize("NFKC").replace(/\\s+/g, " ").trim()));
       const ids = "${narration.map(([, id]) => id).join("")}";
       export const readerAudio = { entries: [...lines].map((text, i) => ({ text, url: "/media/reader/" + ids.slice(i * 24, i * 24 + 24) + ".m4a" })) };`,
      'export { questionLine } from "./src/listen/lines.ts";',
      'export { lineMeanings, wordCard, baseNote, savable, savedMeaning, phraseMerges, applyPhraseMerges, removeSaved } from "./src/listen/senses.ts";',
      'export { answerKey, sentencesIn } from "./src/study/answer-key.ts";',
      'export { discussionFor } from "./src/listen/discuss.ts";',
      'export { applyListenEvent, removeWordReviews, listenReviews, episodeReviews, canFinishEpisode, courseOf, nextEpisodeId, nextInStory, doneCount, recordCheck, checkSpoils } from "./src/listen/state.ts";',
      'export { listenCatalog, episodeId, lineAudioUrl, audioUrl, checkId, parseEpisodeId } from "./src/listen/catalog.ts";',
      'export { legalDocuments, LEGAL_VERSION, PUBLIC_FEEDBACK_URL } from "./src/legal/content.ts";',
    ].join("\n"),
    resolveDir: root,
    loader: "ts",
    sourcefile: "miniprogram-core.ts",
  },
  outfile: resolve(root, "miniprogram/lib/core.js"),
  bundle: true,
  format: "cjs",
  platform: "neutral",
  mainFields: ["module", "main"],
  target: "es2018",
  charset: "utf8",
  minify: true,
  legalComments: "none",
  alias: { react: stub, "react/jsx-runtime": stub },
  plugins: [pure, unseenTexts],
  define: { "process.env.NODE_ENV": '"production"' },
  banner: {
    js: "/* Generated by scripts/build-miniprogram.mjs — do not edit. */",
  },
  metafile: true,
});
const bytes = Object.values(result.metafile.outputs)[0].bytes;
if (bytes > 1_500_000)
  throw new Error(`Mini program core is ${bytes} bytes; keep it under 1.5 MB.`);
process.stdout.write(
  `Built mini program core: ${(bytes / 1024).toFixed(0)} KB.\n`,
);

// The branching dialogues are only needed on their own page, so they live in its subpackage.
const spoken = JSON.parse(
  readFileSync(resolve(root, "src/conversation/audio-manifest.json"), "utf8"),
).entries;
const own = (file, contents) =>
  build({
    stdin: {
      contents,
      resolveDir: root,
      loader: "ts",
      sourcefile: `miniprogram-${file.replace(/\W+/g, "-")}.ts`,
    },
    outfile: resolve(root, "miniprogram/pages", file),
    bundle: true,
    format: "cjs",
    platform: "neutral",
    target: "es2018",
    charset: "utf8",
    minify: true,
    legalComments: "none",
    alias: { react: stub, "react/jsx-runtime": stub },
    plugins: [pure, unseenTexts],
    define: { "process.env.NODE_ENV": '"production"' },
    banner: {
      js: "/* Generated by scripts/build-miniprogram.mjs — do not edit. */",
    },
  });
await own(
  "drills/talk-content.js",
  `export { talkScenes, talkVariants, talkStart, talkTurn, talkCheck } from "./src/study/talk.ts";
      export { talkTwist, twistOf, wordingsOf, ruleOf } from "./src/study/talk-twist.ts";
      export { talkTyped } from "./src/study/talk-typed.ts";
      const files = ${JSON.stringify(Object.fromEntries(spoken.map(({ text, id }) => [text, id])))};
      export const talkAudio = (text) => files[text] ? "/media/conversation/" + files[text] + ".m4a" : "";`,
);
// What judges an answer is only needed where one is given. Each of these pages has its own, so
// that the rules can grow without filling the main package.
await own(
  "drills/judge.js",
  `export { keywordCoverage, compareToReference, checkPattern, settingText, needsFix, certain, contradiction, checkRetelling, isPersonalQuestion, patternTitle, retellLength } from "./src/listen/answers.ts";
      export { stanceOf } from "./src/study/stance.ts";
      export { grammarSlip, slipText } from "./src/study/grammar.ts";
      export { checkDictation, dictationCause, checkWhole, orderFeedback } from "./src/listen/spelling.ts";
      export { checkArgument } from "./src/listen/discuss.ts";`,
);
await own(
  "scripts/judge.js",
  `export { scriptReport } from "./src/scripts/report.ts";
      export { parseScriptDocument, scriptSentences, hasPiece, wholeChecked, togglePieces, normalizeScriptInput, carryStudy, emptyStudy } from "./src/scripts/model.ts";`,
);
await own(
  "route/judge.js",
  `export { answerFinal } from "./src/study/route.ts";
      export { grammarSlip, slipText } from "./src/study/grammar.ts";`,
);
await own(
  "challenge/judge.js",
  `export { answerChallenge } from "./src/study/challenge.ts";
      export { INVITE_CONDITIONS } from "./src/study/invite-check.ts";`,
);
await own("saved/judge.js", `export { checkUse } from "./src/study/use.ts";`);
await own(
  "starter/judge.js",
  `export { checkScene } from "./src/study/directions.ts";`,
);

await own(
  "sentence/lessons.js",
  `export { lessons, lessonGroups, lessonFor, openLesson } from "./src/sentence/library.ts";
      export { foundSections } from "./src/sentence/find.ts";
      export { blocksOf, detailOf, layersOf, ordersOf, rowsOf } from "./src/sentence/view-model.ts";
      export { checkPractice } from "./src/sentence/practice.ts";
      export { sentenceAudioUrl } from "./src/sentence/audio.ts";`,
);

await import("./build-mini-lessons.mjs");

// WeChat refuses a main package over 2 MiB. Source sizes track its own figure closely,
// so stop here while there is still room rather than when an upload fails.
const app = resolve(root, "miniprogram");
const { subPackages } = JSON.parse(
  readFileSync(resolve(app, "app.json"), "utf8"),
);
const separate = subPackages.map((item) => resolve(app, item.root));
// Files the upload leaves out do not count either.
const { packOptions } = JSON.parse(
  readFileSync(resolve(app, "project.config.json"), "utf8"),
);
const ignored = packOptions.ignore.map(({ value }) => resolve(app, value));
const sizeOf = (path) =>
  separate.includes(path) || ignored.includes(path)
    ? 0
    : statSync(path).isDirectory()
      ? readdirSync(path).reduce(
          (sum, name) => sum + sizeOf(resolve(path, name)),
          0,
        )
      : statSync(path).size;
const mainBytes = sizeOf(app);
if (mainBytes > 1_900_000)
  throw new Error(
    `Mini program main package is ${mainBytes} bytes; move content into a subpackage.`,
  );
process.stdout.write(
  `Mini program main package: ${(mainBytes / 1024).toFixed(0)} KB.\n`,
);
