/**
 * Walks through the mini program in WeChat DevTools by tapping its real controls.
 * The steps share one guest record and run in order. Screenshots go to test-results/miniprogram-ui.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { shots, sleep, start } from "./harness.mjs";

let session;
before(
  async () => {
    session = await start();
  },
  { timeout: 120000 },
);
after(() => session?.close());

async function until(check, message, timeout = 10000) {
  const end = Date.now() + timeout;
  for (;;) {
    let value = null;
    try {
      value = await check();
    } catch (error) {
      // DevTools reports this while one page is replacing another. Look again.
      if (!/not on top of page stack/.test(error.message)) throw error;
    }
    if (value) return value;
    if (Date.now() > end)
      throw new Error(
        typeof message === "function" ? await message() : message,
      );
    await sleep(200);
  }
}
const current = () => session.mini.currentPage();
const data = async () => (await current()).data();

async function onPage(name) {
  await until(
    async () => (await current())?.path === `pages/${name}/index`,
    async () => `应打开 ${name}，实际是 ${(await current())?.path}`,
  );
  await until(async () => !(await data()).loading, `${name} 一直在加载`);
}

/** Finds a rendered, enabled control by its visible words. */
async function find(selector, words) {
  return until(
    async () => {
      for (const element of await (await current()).$$(selector)) {
        if (words && !(await element.text()).includes(words)) continue;
        // DevTools reports the attribute as text, so "false" has to be compared, not coerced.
        const disabled = String(await element.attribute("disabled")) === "true";
        const seen = (await element.style("visibility")) !== "hidden";
        if (parseFloat((await element.size()).height) > 0 && !disabled && seen)
          return element;
      }
    },
    async () =>
      `页面 ${(await current()).path} 上没有可点的「${words || selector}」`,
  );
}
const tap = async (selector, words) => (await find(selector, words)).tap();
const has = async (key, value, timeout) =>
  until(
    async () => (await data())[key] === value,
    async () =>
      `${key} 应为 ${value}，实际是 ${JSON.stringify((await data())[key])}`,
    timeout,
  );
const shot = (name) =>
  session.mini.screenshot({ path: join(shots, `${name}.png`) });

async function noError() {
  const { error, saveError } = await data();
  assert.equal(error || saveError || "", "");
}
const TABS = ["today", "vocab", "listen", "me"];
/** The page on the screen and the tab that is lit. They have to be the same one. */
const litTab = () =>
  session.mini.evaluate(() => {
    const page = getCurrentPages().slice(-1)[0];
    const bar = page.getTabBar && page.getTabBar();
    return [page.route, bar ? bar.data.selected : null];
  });
async function openTab(name) {
  await session.mini.switchTab(`/pages/${name}/index`);
  await onPage(name);
  assert.deepEqual(await litTab(), [`pages/${name}/index`, TABS.indexOf(name)]);
}

/** The ways to practise at the end of 今天: a ticket each, and rows for the rest. */
async function more(words) {
  await tap(words === "我的成长" ? ".extra" : ".play", words);
}

test("新用户：只回答一个问题就开始第一次练习", async () => {
  await openTab("today");
  await find(".choice", "put off the match");
  await shot("welcome");
  await tap(".choice", "My name is Lin.");
  await onPage("starter");
  await shot("welcome-first");
  await openTab("today");
  // One thing to do until the first practice is finished, and a way to see the rest.
  await find("button", "先试一句");
  await shot("welcome-back");
  await tap("button", "先看看全部内容");
  await find(".play", "单词快闯");
  assert.equal((await data()).listen.id, "work-1");
  await noError();
});

test("四个标签页都能打开，且包里没有 AI 页面", async () => {
  for (const [name, selector, words] of [
    ["today", "button", "先试一句"],
    ["vocab", "button", "学这个词"],
    ["listen", ".continue", "第一天"],
    ["me", "button", "检查连接"],
  ]) {
    await openTab(name);
    await find(selector, words);
    await noError();
    await shot(`tab-${name}`);
  }
  await openTab("today");
  // Reviewers open pages by path, so an unlinked page still counts.
  const pages = await session.mini.evaluate(() => __wxConfig.pages);
  assert.ok(pages.some((page) => page.startsWith("pages/today/")));
  assert.deepEqual(
    pages.filter((page) => /^pages\/(ai|chat)\//.test(page)),
    [],
  );
});

test("点标签：马上高亮，连续快点之后高亮和页面仍一致", async () => {
  await openTab("today");
  const taps = (order, gap) =>
    session.mini.evaluate(
      (list, wait) =>
        new Promise((done) => {
          const lit = [];
          const step = () => {
            if (!list.length) return done(lit);
            const index = list.shift();
            const bar = getCurrentPages().slice(-1)[0].getTabBar();
            bar.open({ currentTarget: { dataset: { index } } });
            lit.push(bar.data.selected);
            setTimeout(step, wait);
          };
          step();
        }),
      order,
      gap,
    );
  assert.deepEqual(await taps([1, 2, 3, 0], 900), [1, 2, 3, 0]);
  for (const order of [
    [1, 2],
    [3, 1, 2],
    [0, 3, 0, 1],
  ]) {
    await taps([...order], 60);
    await sleep(1200);
    const [route, lit] = await litTab();
    assert.equal(route, `pages/${TABS[lit]}/index`);
  }
  await openTab("today");
});

test("首课：看原句、作答、对照说法，小结改成讲稿并保存", async () => {
  await openTab("today");
  await tap(".warm");
  await onPage("starter");
  await tap("button", "看原句");
  await has("visible", true);
  // The sentence has to be seen at once, whatever the size of the screen.
  await until(
    () =>
      session.mini.evaluate(
        () =>
          new Promise((done) =>
            wx
              .createSelectorQuery()
              .select("#line")
              .boundingClientRect()
              .selectViewport()
              .boundingClientRect()
              .exec(([line, view]) =>
                done(
                  Boolean(line) && line.top >= 0 && line.bottom <= view.height,
                ),
              ),
          ),
      ),
    "看原句打开后，句子不在屏幕里",
  );
  const { item } = await data();
  await tap(".option", item.options[item.answer]);
  await until(
    async () => (await data()).item.phase === "answer",
    "选择后没有进入回答步骤",
  );
  await tap("button", "看看一种说法");
  await tap("button", "我已练过，查看小结");
  await until(
    async () => (await data()).item.phase === "summary",
    "没有出现小结",
  );
  await shot("starter-summary");
  await tap("button", "改成我的讲稿");
  await onPage("scripts");
  await tap("button", "保存到本机");
  await find("view", "点击一句练习");
  await noError();
  await shot("script");
  await openTab("today");
  await has("warmup", true);
});

test("词汇：会的词换成下一个生词，学完一组进入自测", async () => {
  await openTab("vocab");
  for (let step = 0; step < 40; step += 1) {
    const { current: card } = await data();
    if (card?.type !== "intro") break;
    await tap("button", step === 1 ? "我已经会了" : "学这个词");
    await until(async () => {
      const { current: next } = await data();
      return next?.type !== "intro" || next.rank !== card.rank;
    }, "点完后没有换到下一张卡");
    // A tap this soon after a new card counts as the second half of a double tap.
    await sleep(450);
  }
  const { current: quiz, done } = await data();
  assert.ok(!done && quiz && quiz.type !== "intro", "学过的词应进入自测");
  await noError();
  await shot("vocab-quiz");
});

/** The sheet slides out before the page is told. */
async function closeWord() {
  await tap(".toggle", "关闭");
  await until(async () => !(await data()).selection, "释义没有关掉");
}

test(
  "听力：完整播放首集、答题、逐句查词并完成",
  { timeout: 120000 },
  async () => {
    await openTab("listen");
    await tap(".continue");
    await onPage("episode");
    await tap("button", "开始播放");
    await until(async () => (await data()).playing >= 2, "没有连续播放", 20000);
    // Leaving in the middle keeps the sentence and the choices.
    const [chosen] = (await data()).questions;
    await tap(
      ".option",
      chosen.options.find((option) => option.index === chosen.answer).text,
    );
    await has("answered", 1);
    await openTab("listen");
    await tap(".continue", "继续听");
    await onPage("episode");
    const { resumeFrom, answered } = await data();
    assert.ok(resumeFrom >= 2, `应接着听，实际从第 ${resumeFrom + 1} 句开始`);
    assert.equal(answered, 1);
    await shot("listen-resume");
    await tap("button", `从第 ${resumeFrom + 1} 句继续听`);
    await has("plays", 1, 70000);
    for (const question of (await data()).questions)
      await tap(
        ".option",
        question.options.find((option) => option.index === question.answer)
          .text,
      );
    await tap("button", "提交");
    await has("submitted", true);
    const { correct, questions } = await data();
    assert.equal(correct, questions.length);
    await shot("listen-answered");
    await tap("button", "看原文，逐句听");
    await has("step", "study");
    await tap(".en text", "Welcome");
    await until(
      async () => (await data()).selection?.word,
      "点单词没有查到释义",
    );
    await shot("listen-word");
    await closeWord();
    // Either word of a phrase opens it, and saving one marks both.
    await tap(".en text", "worry");
    await until(async () => (await data()).selection?.word, "短语没有查到释义");
    assert.equal((await data()).selection.definition, "别担心");
    await tap("button", "收藏短语 Don't worry");
    await tap("button", "只收藏单词 worry");
    await closeWord();
    await tap(".en text", "Don't");
    await until(
      async () => (await data()).selection?.starred,
      "同一短语的另一个词没有显示已收藏",
    );
    await shot("listen-phrase");
    await closeWord();
    await tap("button", "听懂了，完成这一集");
    await has("step", "summary");
    await noError();
    await openTab("today");
    await has("listened", true);
  },
);

test("阅读：看翻译、答错一题，再从待练只重做错题", async () => {
  await openTab("today");
  await tap(".task", "分级阅读");
  await onPage("reader");
  await tap("button", "开始精读");
  await find("button", "全文通读");
  await shot("reader");
  await tap("button", "逐句听，查看翻译");
  await has("mode", "line");
  await tap("button", "看翻译");
  await until(async () => (await data()).revealed[0], "没有显示翻译");
  await tap("button", "阅读理解");
  const { passage } = await data();
  session.reader = passage.id;
  for (const [i, question] of passage.questions.entries())
    await tap(
      ".option",
      question.options[
        i ? question.answer : (question.answer + 1) % question.options.length
      ],
    );
  await tap("button", "核对答案");
  await has("submitted", true);
  await tap("button", "完成精读，不朗读");
  await has("step", "summary");
  await noError();
  await tap("button", "返回今日三项");
  await onPage("today");
  await openTab("me");
  await shot("me-mistakes");
  // One kind a row. With a single thing in it the row leads straight there.
  await tap(".line", "阅读");
  await onPage("reader");
  await until(async () => (await data()).retry, "没有进入错题重做");
  const visible = [];
  for (const card of await (await current()).$$(".card"))
    if (parseFloat((await card.size()).height) > 0) visible.push(card);
  assert.equal(visible.length, 1, "只应显示答错的那一题");
  await shot("reader-mistake");
  const [first] = passage.questions;
  await tap(".option", first.options[first.answer]);
  // Looking something up in the text keeps the single question.
  await tap("button", "回到原文");
  await find("button", "回到错题 · 1 题");
  await shot("reader-back-to-mistake");
  await tap("button", "回到错题 · 1 题");
  await has("canSubmit", true);
  await tap("button", "核对答案");
  await tap("button", "看小结");
  await has("mistakes", 0);
  assert.deepEqual((await data()).first, { answered: 2, correct: 1 });
  await shot("reader-corrected");
  await openTab("today");
  await until(
    async () => (await data()).reading.done,
    "首页没有显示阅读已完成",
  );
  await shot("today-progress");
});

test("成长：数字对得上刚才的练习，点进去能回到原题", async () => {
  await openTab("today");
  await more("我的成长");
  await onPage("growth");
  const { report } = await data();
  assert.equal(report.corrected, 1, "刚才订正了一道阅读题");
  // The one sentence read in translation holds neither answer.
  assert.equal(
    report.groups.read.text,
    "共练习 2 题。独立作答 2 题，第一次答对 1 题。第一次没独立答对的，现在：看过答案后答对 1 题",
  );
  assert.equal(
    report.groups.listen.text,
    "共练习 2 题。独立作答 2 题，第一次答对 2 题",
  );
  await noError();
  await shot("growth");
  await tap(".number", "已订正的题");
  await until(async () => (await data()).view === "corrected", "没有打开明细");
  await shot("growth-corrected");
  await tap(".line", "已订正");
  await onPage("reader");
  await session.mini.navigateBack();
  await onPage("growth");
  assert.equal((await data()).view, "corrected", "返回后应还在明细");
  await session.mini.navigateBack();
  await until(async () => (await data()).report, "没有回到总览");
  await tap(".line", "初步认识");
  await until(async () => (await data()).view === "words", "没有打开词汇明细");
  await shot("growth-words");
});

test("保留回答：先说明再保存，在成长页能看到并删除", async () => {
  await session.mini.reLaunch("/pages/starter/index?id=trip");
  await onPage("starter");
  const { item } = await data();
  await tap("button", "看原句");
  await tap(".option", item.options[item.answer]);
  await until(
    async () => (await data()).item.phase === "answer",
    "没有进入回答",
  );
  const own = "Go straight, then turn left.";
  await (await find("textarea")).input(own);
  await has("answer", own);
  await tap("button", "看看一种说法");
  await tap("button", "我已练过，查看小结");
  await until(async () => (await data()).item.phase === "summary", "没有小结");
  await session.mini.mockWxMethod("showModal", {
    confirm: true,
    cancel: false,
  });
  try {
    await tap("button", "保留这次回答");
    await has("keep", "kept");
    await shot("keep-answer");
    await openTab("today");
    await more("我的成长");
    await onPage("growth");
    await tap(".line", "我保留的回答");
    await until(async () => (await data()).kept?.length === 1, "没有列出");
    assert.equal((await data()).kept[0].answer, own);
    await noError();
    await shot("growth-kept");
    await tap("button", "删除");
    await until(async () => !(await data()).kept.length, "没有删除");
  } finally {
    await session.mini.restoreWxMethod("showModal");
  }
});
test("新情景：写错星期再订正，第一次的结果不变，每周小结能打开", async () => {
  await openTab("today");
  await more("我的成长");
  await onPage("growth");
  // The note of another row mentions this one, so its own name is tapped.
  await tap(".line .name", "换个情景试试");
  await onPage("challenge");
  await shot("challenge-task");
  const { task } = await data();
  const write = async (text) => {
    await (await find("textarea")).input(text);
    await has("answer", text);
    await tap("button", "提交");
    await until(async () => (await data()).result, "提交后没有结果");
  };
  await write("Could you join the call on Sunday?");
  assert.equal((await data()).result.verdict, "conflict");
  await shot("challenge-result");
  await tap("button", "改一改再提交");
  await write(task.sample);
  const { result, records } = await data();
  assert.equal(result.verdict, "pass");
  assert.match(records[0].text, /日期有误，已订正/);
  await tap("button", "完成");
  await until(async () => (await data()).opens, "没有预告下一题");
  await noError();
  await shot("challenge-done");
  await session.mini.navigateBack();
  await onPage("growth");
  await tap(".line", "这周学会了什么");
  await onPage("week");
  await until(async () => (await data()).report, "没有打开周报");
  assert.equal((await data()).report.days, 1);
  assert.equal((await data()).report.corrected.length, 1);
  await noError();
  await shot("week");
});
test("职场路线：做第一次、跳过一次，综合挑战按三项给反馈", async () => {
  await openTab("today");
  await more("职场路线");
  await onPage("route");
  await until(async () => (await data()).report, "没有打开路线");
  await shot("route");
  await tap("button", "第一天");
  await until(
    async () => (await data()).step?.id === "first-day",
    "没有打开第一次",
  );
  await (await find("textarea")).input("Hi, I'm Wei. I'm the new designer.");
  await has("filled", true);
  await tap("button", "提交");
  await until(async () => (await data()).result, "提交后没有结果");
  await shot("route-own");
  await tap("button", "都说到了");
  await has("self", "yes");
  await tap("button", "下一站：认识同事");
  await until(
    async () => (await data()).step?.id === "colleagues",
    "没有进入下一次",
  );
  await tap("button", "先跳过");
  // The invitation was already written in an earlier step.
  await until(
    async () => (await data()).step?.id === "scope",
    "跳过后没有往下走",
  );
  await session.mini.navigateBack();
  await until(async () => (await data()).report?.done === 2, "路线进度不对");
  await tap(".line", "综合挑战");
  await until(
    async () => (await data()).step?.id === "final",
    "没有打开综合挑战",
  );
  const boxes = await (await current()).$$("textarea");
  const texts = [
    "The testing isn't finished yet.",
    "We could launch on June 13.",
    "Would that work for you?",
  ];
  for (const [i, text] of texts.entries()) await boxes[i].input(text);
  await has("filled", true);
  await shot("route-final");
  await tap("button", "提交");
  await until(async () => (await data()).result, "提交后没有结果");
  const { result } = await data();
  assert.deepEqual(
    result.parts.map(({ verdict }) => verdict),
    ["pass", "conflict", "pass"],
  );
  await noError();
  await shot("route-final-result");
});
test("地图和月度挑战：能进一个地方，未到时间写明哪天开放", async () => {
  await openTab("today");
  await more("我的成长");
  await onPage("growth");
  await tap(".line", "闯关地图");
  await onPage("map");
  await until(async () => (await data()).report, "没有打开地图");
  await shot("map");
  await tap(".stop", "一个人的旅行");
  await until(async () => (await data()).place?.id === "trip", "没有进入地点");
  await shot("map-place");
  await session.mini.navigateBack();
  await session.mini.navigateBack();
  await onPage("growth");
  await tap(".line", "月度挑战");
  await onPage("month");
  const { report } = await data();
  assert.equal(report.open, false, "刚做完第一道，月度挑战不应开放");
  await find(".card", "开放");
  await noError();
  await shot("month");
  await session.mini.navigateBack();
  await onPage("growth");
  await shot("growth-preferences");
});
test("玩法：接话能自己拼句，单词快闯能计时，挑战关先听后答", async () => {
  await openTab("today");
  await tap("button", "看全部 12 个场景");
  await until(
    async () => (await data()).scenes?.length === 12,
    "没有列出接话场景",
  );
  await shot("talk-list");
  await tap(".card", "把一杯饮料点清楚");
  await until(async () => (await data()).turn, "没有开始对话");
  await tap(".option", (await data()).turn.choices[0].label);
  await until(async () => (await data()).board, "没有出现拼句");
  await shot("talk-build");
  for (const { text } of (await data()).board.answer) {
    const used = (await data()).board.built.length;
    await tap(".token", text);
    await until(
      async () => (await data()).board.built.length > used,
      `没有选中 ${text}`,
    );
  }
  await tap("button", "就这么说");
  await has("right", true);
  await shot("talk-right");
  await tap("button", "继续");
  await until(async () => (await data()).log.length === 3, "对方没有接着说");
  await session.mini.navigateBack();
  await until(async () => (await data()).open, "返回后没有回到场景列表");

  await openTab("today");
  await more("单词快闯");
  await until(async () => (await data()).loading === false, "没有准备好单词");
  await tap("button", "切换到安静模式");
  await tap("button", "开始");
  await has("state", "play");
  await shot("rush");
  // One answer can be part of another ("he" and "there"), so the whole text has to match.
  const pickExactly = async ({ text }) => {
    for (const option of await (await current()).$$(".option"))
      if ((await option.text()).trim() === text) return option.tap();
    throw new Error(`没有找到选项 ${text}`);
  };
  for (let i = 0; i < 3; i += 1) {
    const { task } = await data();
    await pickExactly(task.options.find((option) => option.rank === task.rank));
    await until(
      async () => (await data()).task?.rank !== task.rank,
      "答对后没有换题",
    );
  }
  assert.equal((await data()).score.right, 3);
  for (let i = 0; (await data()).state === "play" && i < 60; i += 1) {
    const { task } = await data();
    if (!task) break;
    const pick = task.options.find(
      (option) => (option.rank === task.rank) === i > 0,
    );
    await pickExactly(pick);
    await until(async () => {
      const now = await data();
      return now.state === "over" || now.task?.rank !== task.rank;
    }, "作答后没有换题");
  }
  await has("state", "over", 95000);
  await shot("rush-over");
  assert.ok((await data()).missed[0].next, "没有写明错词哪天复习");
  await tap("button", "重练还没订正的");
  await has("extra", true);
  await openTab("today");

  await session.mini.navigateTo("/pages/map/index?place=school");
  await onPage("map");
  await until(async () => (await data()).levels, "没有列出关卡");
  await shot("map-levels");
  assert.match(
    (await data()).levels.find((item) => item.check).title,
    /集之后/,
  );
  await tap(".boss", "挑战关");
  await until(
    async () => (await data()).questions?.length === 4,
    "挑战关没有题目",
  );
  await shot("check");
  await noError();
});

test("追问：无提示挑战和理由检查", async () => {
  await session.mini.navigateTo("/pages/drills/discuss?id=ideas-1");
  await until(
    async () =>
      (await current())?.path === "pages/drills/discuss" &&
      !(await data()).loading,
    "没有打开追问页",
  );
  await tap("button", "看原话");
  await tap("button", "继续追问");
  const box = await (await current()).$("textarea");
  await box.input("I think nurses can't, because they touch patients.");
  await tap("button", "看看还缺什么");
  await until(async () => (await data()).check, "没有出现检查结果");
  assert.deepEqual(
    (await data()).check.parts.map((part) => part.found),
    [true, true, false],
  );
  await shot("discuss");
  await openTab("today");
});

test("中英拆句：从今天页进入，点词块两边一起亮，切换看法，练习能核对", async () => {
  await openTab("today");
  // The ticket itself can be played with: a word and its English light up together.
  const { games } = await data();
  const first = games.line.zh.find(({ mate }) => mate);
  await tap(".word", first.text);
  await until(
    async () =>
      (await data()).games.line.en.some(
        ({ mate, look }) => mate === first.mate && look === "mate",
      ),
    "点了中文词，英文没有跟着亮",
  );
  await shot("plays");
  await tap(".foot-line", "中英拆句");
  await onPage("sentence");
  await until(
    async () =>
      (await data()).lesson?.originalText ===
      games.line.zh.map(({ text }) => text).join("") + games.line.zhEnd,
    "没有打开票面上的这一句",
  );
  await tap("button", "全部句子");
  await has("lesson", null);
  await tap(".range", "按语法");
  await tap(".line", "你今天忙吗？");
  await until(async () => (await data()).lesson, "没有打开这一句");
  await tap(".block", "吗");
  await until(
    async () =>
      (await data()).en.find(({ text }) => text === "Are").look.includes("kin"),
    async () =>
      `点「吗」后 Are 没有亮：${JSON.stringify((await data()).en.map(({ text, look }) => [text, look]))}`,
  );
  assert.match((await data()).detail.relations[0].note, /are 不是“吗”的翻译/);
  await tap(".range", "深入学");
  await has("mode", "deep");
  await shot("sentence");
  await tap("button", "看参考答案");
  await until(async () => (await data()).practice[0].shown, "没有显示参考答案");
  await noError();
  await tap("button", "下一句");
  await until(
    async () => (await data()).lesson.translation !== "Are you busy today?",
    "没有换到下一句",
  );
});

test("我的：连接检查通过，协议能打开", async () => {
  await openTab("me");
  await tap("button", "检查连接");
  const connection = await until(
    async () => (await data()).connection,
    "连接检查没有结果",
    20000,
  );
  assert.deepEqual(
    [connection.health.ok, connection.audio.ok],
    [true, true],
    JSON.stringify(connection),
  );
  for (const words of ["用户协议", "隐私政策"]) {
    await openTab("me");
    await tap(".link", words);
    await onPage("legal");
    await until(
      async () => (await data()).doc?.sections.length,
      `${words} 没有正文`,
    );
  }
  await shot("privacy");
});

test("复测：生词本显示短语，进行中的定级能改做文字题", async () => {
  await openTab("me");
  await tap("button", "生词本");
  await onPage("vocab");
  await until(async () => (await data()).bookRows, "没有打开生词本");
  assert.deepEqual(
    (await data()).bookRows.map((row) => [
      row.word,
      row.zh,
      row.base ? row.base.text : "",
    ]),
    [
      ["Don't worry", "别担心", "单词 worry"],
      ["worry", "担心", ""],
    ],
  );
  await shot("word-book");
  await openTab("today");
  // Today's words are all done by now, so the entry on this page is gone.
  await session.mini.evaluate(
    (key) => wx.setStorageSync(key, true),
    `${session.prefix}startPlacement`,
  );
  await openTab("vocab");
  await tap("button", "开始完整测试");
  await find("button", "现在不方便听");
  await shot("placement-sound");
  await tap("button", "现在不方便听");
  await until(
    async () => (await data()).placement?.phase === "sight",
    "没有换到文字题",
  );
  assert.equal((await data()).placement.total, 30);
  await shot("placement-text");
  await tap(".pause", "暂停测试");
  await noError();
});

test("只练 3 分钟：两步都能做，中途离开能接着做，今日三项只按原规则算", async () => {
  await openTab("today");
  const before = await data();
  // The only due word may be in this set, and then the words really are finished.
  const expected = (now) =>
    before.finished + Number(now.vocab.done) - Number(before.vocab.done);
  const isShort = () =>
    until(
      async () =>
        (await current()).path === "pages/drills/short" &&
        !(await data()).loading,
      "没有打开短练",
    );
  await tap(".short");
  await isShort();
  assert.equal((await data()).step, 1);
  await shot("short-first");
  const { choice } = await data();
  await tap(
    ".option",
    choice.options.find(({ id }) => id === choice.answer).text,
  );
  await until(async () => (await data()).picked !== null, "选择后没有反馈");
  await session.mini.navigateBack();
  await onPage("today");
  await until(
    async () => /还差写 1 句话/.test((await data()).shortNote),
    "首页没有显示停在第二步",
  );
  await tap(".short");
  await isShort();
  assert.equal((await data()).step, 2);
  // A sentence that is clearly off is changed first, and the words stay in the box.
  await (await find("textarea")).input("I do not know");
  await tap("button", "核对");
  await until(async () => (await data()).result, "没有核对结果");
  await shot("short-fix");
  await tap("button", "修改后再试");
  await until(async () => !(await data()).result, "没有回到输入框");
  assert.equal((await data()).text, "I do not know");
  await (await find("textarea")).input((await data()).reference);
  await tap("button", "核对");
  await until(async () => (await data()).result?.ok, "改对后没有通过");
  await shot("short-second");
  await tap("button", "完成短练");
  await has("step", 3);
  const { finished } = await data();
  await noError();
  await shot("short-done");
  await tap("button", "回到今天");
  await onPage("today");
  await until(
    async () => /已完成/.test((await data()).shortNote),
    "首页没有显示短练已完成",
  );
  const now = await data();
  assert.equal(now.finished, expected(now));
  assert.equal(finished, now.finished, "短练页和首页的数字应一致");
  await session.mini.navigateTo("/pages/growth/index?view=write");
  await onPage("growth");
  assert.ok(
    (await data()).items.some(({ trail }) => trail),
    "成长页没有并排显示第一次和最近一次",
  );
  await shot("growth-trail");
  await openTab("today");
  await until(async () => !(await data()).loading, "首页没有加载完");
  // Put right with the answer just read. That is progress only once it is done alone on a later day.
  assert.ok(!(await data()).moment, "刚看过答案的订正不应算作进步");
  await shot("today-after-short");
});
test("账号：注册后带入游客进度，退出后回到游客", async () => {
  await openTab("today");
  const { finished } = await data();
  assert.ok(finished >= 2, `前面的练习应已计入今日，实际 ${finished}`);
  await openTab("me");
  await tap("button", "用账号密码登录");
  await onPage("login");
  await tap(".switch view", "注册");
  await has("mode", "register");
  const fields = await (await current()).$$("input");
  const account = `ui_${randomBytes(4).toString("hex")}`;
  await fields[0].input(account);
  await fields[2].input(`River-${randomBytes(6).toString("hex")}`);
  await tap("button", "创建账号");
  await until(
    async () => /用户协议/.test((await data()).error),
    "没有勾选协议时应提示",
  );
  await tap(".agree");
  await has("agreed", true);
  await tap("button", "创建账号");
  await onPage("code");
  await tap(".kept");
  await has("kept", true);
  await tap("button", "进入学习");
  await onPage("today");
  await has("finished", finished);
  await openTab("me");
  assert.equal((await data()).user.username, account);

  // Finishing a dialogue once blocked every later upload. The server must have it, and what follows.
  const cloud = () => {
    const [row] = session.server.db
      .prepare("SELECT progress_json AS json FROM cloud_progress")
      .all();
    return row ? JSON.parse(row.json) : null;
  };
  await session.mini.navigateTo("/pages/drills/talk?id=directions");
  for (let turn = 0; turn < 12 && !(await data()).over; turn += 1) {
    const { turn: now, log } = await data();
    await tap(".option", now.choices[0].label);
    await tap("button", "看看怎么说");
    await has("right", true);
    await tap("button", "继续");
    await until(async () => {
      const next = await data();
      return next.over || next.log.length > log.length + 1;
    }, "对话没有往下走");
  }
  await has("over", true);
  await shot("talk-over");
  assert.ok((await data()).results.open, "看了示范的句子应留下来再练");
  await tap("button", "只重练这");
  await until(async () => (await data()).drill, "没有开始重练");
  await shot("talk-again");
  // The second visit brings something unexpected, and replies can be typed.
  await session.mini.redirectTo("/pages/drills/talk?id=directions");
  await until(async () => (await data()).turn, "没有开始第二次对话");
  await tap(".option", (await data()).turn.choices[0].label);
  await tap("button", "自己打字");
  await has("typing", true);
  await (await find("textarea")).input("I want the way");
  await tap("button", "就这么说");
  await has("wrong", true);
  await shot("talk-typing");
  await tap("button", "看看怎么说");
  await has("right", true);
  await tap("button", "继续");
  await has("twist", "对方没听清");
  await shot("talk-twist");
  await tap("button", "改回拼词");
  await until(
    () => cloud()?.starter?.days.length,
    "完成对话后没有同步到服务器",
  );
  await session.mini.navigateTo("/pages/episode/index?id=city-1");
  await onPage("episode");
  await tap(".tools .toggle", "收藏本集");
  await until(
    () => cloud().listen?.episodes["city-1"]?.favorite,
    "对话之后的记录没有同步到服务器",
  );
  await noError();

  // Report a question without leaving it. DevTools cannot type into WeChat's own dialog,
  // so its answer is supplied here; the last test opens a real dialog.
  await session.mini.navigateTo(`/pages/reader/index?id=${session.reader}`);
  await onPage("reader");
  // A text that is done opens on its results, with the questions one tap away.
  await has("step", "summary");
  await find("button", "重读原文");
  await tap(".line", "查看理解题");
  await has("submitted", true);
  await session.mini.mockWxMethod("showModal", {
    confirm: true,
    content: "第二个选项也说得通",
  });
  await tap(".report", "这题有问题");
  const { db } = session.server;
  await until(
    () => db.prepare("SELECT count(*) AS n FROM feedback").get().n === 1,
    "报错没有送到服务器",
  );
  await session.mini.restoreWxMethod("showModal");
  assert.equal((await data()).submitted, true);
  await shot("reader-report");
  // WeChat's own way back: the results, then the text from there, its questions, and the text again.
  await session.mini.navigateBack();
  await has("step", "summary");
  await tap("button", "重读原文");
  await has("step", "read");
  await tap("button", "重做理解题");
  await has("submitted", false);
  await session.mini.navigateBack();
  await has("step", "read");

  await openTab("me");
  await tap(".feedback", "问题和建议");
  await onPage("feedback");
  await tap(".kind", "想要新功能");
  const [box] = await (await current()).$$("textarea");
  await box.input("想要夜间模式，晚上看着不刺眼。");
  await tap("button", "提交");
  await until(
    async () => (await data()).items?.length === 2,
    "没有列出两条反馈",
  );
  await noError();
  db.prepare(
    "UPDATE feedback SET status='done',reply='谢谢，已改好，更新后就能看到。',unread=1 WHERE kind='content'",
  ).run();
  await openTab("me");
  await has("replies", 1);
  await shot("me-feedback");
  await tap(".replied", "有新回复");
  await onPage("feedback");
  await until(
    async () => (await data()).items?.some((item) => item.reply),
    "没有显示回复",
  );
  await shot("feedback");

  await openTab("me");
  await tap("button", "退出登录");
  await until(async () => !(await data()).user, "退出后仍显示账号");
  await openTab("today");
  await has("finished", 0);
});

test("微信登录：协议确认弹窗能打开", async () => {
  // Registering in the step before already recorded consent.
  await session.mini.evaluate(
    (key) => wx.removeStorageSync(key),
    `${session.prefix}consent`,
  );
  await session.mini.reLaunch("/pages/login/index");
  await onPage("login");
  await tap("button", "微信一键登录");
  // DevTools cannot press the dialog's own buttons. A dialog WeChat refuses, for example over
  // a long button text, ends the attempt at once with an error instead of waiting here.
  await sleep(1500);
  const { busy, error } = await data();
  assert.deepEqual({ busy, error }, { busy: true, error: "" });
  await shot("wechat-consent");
});
test("全程没有脚本错误，注册请求只到本地服务", () => {
  assert.deepEqual(session.problems, []);
  assert.ok(session.server.requests.includes("/api/auth/register"));
});
