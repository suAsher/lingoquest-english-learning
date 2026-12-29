/** 每个页面滚到底，检查内容有没有被悬浮条或标签栏挡住。SIZE=375x667 是电脑上的小窗口，327x327 是极限。PART=1 或 2 只跑一半。 */
export default async ({ go, tab, tap, set, shot, sleep, store, mini, down, data, find }) => {
  let bad = 0;
  const check = async (name) => {
    await down(99999); await sleep(350);
    const r = await mini.evaluate(() => new Promise((done) => {
      const page = getCurrentPages().slice(-1)[0], q = wx.createSelectorQuery();
      const kids = [".page", ".chat"].flatMap((box) => ["view", "button", "text", "textarea"].map((tag) => box + ">" + tag)).join(",");
      q.selectAll(kids).boundingClientRect(); q.selectAll(".dock").boundingClientRect(); q.selectAll(".chat").boundingClientRect(); q.selectAll(".shade,.sheet").boundingClientRect();
      q.exec(([all, docks, chat, over]) => { const { windowHeight, safeArea, screenHeight } = wx.getWindowInfo(); const bar = page.getTabBar && page.getTabBar();
        const same = (a, b) => a.top === b.top && a.height === b.height && a.width === b.width;
        const own = all.filter((r) => r.height > 0 && ![...docks, ...chat, ...over].some((x) => same(x, r)));
        const end = Math.max(0, ...own.map((r) => r.bottom)); const dock = docks[0];
        const top = dock ? dock.top : bar && !bar.data.hidden ? windowHeight - 72 - Math.max(0, screenHeight - safeArea.bottom) / 2 : windowHeight;
        done([Math.round(end), Math.round(top), windowHeight]); });
    }));
    const hidden = r[0] - r[1]; if (hidden > 0) { bad += 1; console.log("挡住", name, hidden, "px", r.join("/")); }
    await shot(name + "-end");
  };
  const part = Number(process.env.PART || 0);
  const step = async (name, act) => { if (part && (Number(name.slice(0, 2)) < 14 ? 1 : 2) !== part) return; try { await act(); await sleep(250); if (process.env.SHOTS) await shot(name); await check(name); } catch (e) { console.log("×", name, e.message); } };
  const call = (m, d) => mini.evaluate((m, d) => { const p = getCurrentPages().pop(); p[m](d ? { currentTarget: { dataset: d } } : undefined); }, m, d || null);
  if (part !== 2) await store("new");
  await step("01-welcome", () => tab("today"));
  await step("02-level", async () => { await tap(".choice", "I need to change my ticket."); await sleep(900); });
  await step("03-starter-answer", async () => { const { item } = await data(); await call("choose", { index: item.answer }); });
  await step("04-starter-reveal", () => call("reveal"));
  await step("05-starter-summary", () => call("finish"));
  await store("rich");
  await step("06-today", () => tab("today"));
  await step("07-vocab-wrong", async () => { await tab("vocab"); const { current } = await data(); await call("pick", { rank: current.options.find((o) => o.rank !== current.rank).rank }); await sleep(900); });
  await step("08-book", () => call("openBook"));
  await step("09-placement", () => call("openPlacement"));
  await step("10-listen", () => tab("listen"));
  await step("11-me", () => tab("me"));
  await step("12-episode", () => go("/pages/episode/index?id=career-1"));
  await step("13-episode-cut", () => set({ interrupted: true }));
  await step("14-text", async () => { await go("/pages/reader/index?id=new-coworker"); await call("go", { step: "read" }); });
  await step("15-questions", () => call("go", { step: "questions" }));
  await step("16-growth", () => go("/pages/growth/index"));
  await step("17-map", () => go("/pages/map/index"));
  await step("18-check", () => go("/pages/drills/check?id=work-c4"));
  await step("19-talk", async () => { await go("/pages/drills/talk?id=drink"); const d = await data(); if (!d.scene) await call("open", { id: d.scenes[0].id }); await sleep(300); await call("choose", { id: (await data()).turn.choices[0].id }); });
  await step("20-talk-wrong", async () => { const { board } = await data(); for (const t of [...board.slots].reverse()) { await call("toggleToken", { id: t.id }); } await sleep(200); await call("say"); });
  await step("21-talk-typing", async () => { await call("switchTyping"); await sleep(200); await set({ text: "I would really like something nice to drink please, anything warm will do", doubt: true, message: "和参考说法不同。对照一下，对方能听懂你的意思吗？" }); });
  await step("22-short", () => go("/pages/drills/short"));
  await step("23-short-self", async () => { const { choice } = await data(); if (choice) { await call("pick", { id: choice.answer }); await call("write"); } await sleep(200); });
  await step("24-rush", () => go("/pages/drills/rush"));
  await step("25-route", () => go("/pages/route/index?id=first-day"));
  await step("26-challenge", () => go("/pages/challenge/index"));
  await step("27-scripts", () => go("/pages/scripts/index"));
  console.log("被挡住的页面", bad);
};
