/** 最后检查：每种机型都看这些页面，同时找出横向溢出。SIZE=375x667 node design-lab/shared/mp.mjs design-lab/shared/scene-sizes.mjs <目录> */
export default async ({ go, tab, tap, set, shot, sleep, store, mini, down }) => {
  const check = async (name) => {
    await shot(name);
    const wide = await mini.evaluate(() => new Promise((done) => wx.createSelectorQuery().selectAll(".page view, .page button, .page text, .page image, .sheet view, .sheet button").boundingClientRect((all) => {
      const w = wx.getWindowInfo().windowWidth;
      done(all.filter((r) => r.width > 0 && r.height > 0 && (r.right > w + 1 || r.left < -1)).length);
    }).exec()));
    if (wide) console.log("横向溢出", name, wide);
  };
  const step = async (name, act) => { try { if (act) await act(); await check(name); } catch (e) { console.log("×", name, e.message); } };
  await store("rich");
  await step("01-today", () => tab("today"));
  await step("02-today-end", () => down(1200));
  await step("03-vocab", () => tab("vocab"));
  await step("04-listen", () => tab("listen"));
  await step("05-texts", () => tap(".range", "文章"));
  await step("06-me", () => tab("me"));
  await step("07-episode", () => go("/pages/episode/index?id=career-1"));
  await step("08-episode-play", async () => { await tap("button", "继续听"); await sleep(1500); });
  await step("09-ask", () => tap("button", "先看对话").then(() => sleep(600)));
  await step("10-line", async () => { await go("/pages/reader/index?id=new-coworker"); await tap("button", "开始精读"); await tap("button", "逐句听，查看翻译"); });
  await step("11-growth", () => go("/pages/growth/index"));
  await step("12-route", () => go("/pages/route/index"));
  await step("13-map", () => go("/pages/map/index"));
  await step("14-place", () => go("/pages/map/index?place=work"));
  await step("15-check", async () => { await go("/pages/drills/check?id=work-c4"); });
  await step("16-talk", async () => { await go("/pages/drills/talk?id=directions"); });
  await step("17-short", () => go("/pages/drills/short"));
  await step("18-week", () => go("/pages/week/index"));
  await step("19-month", () => go("/pages/month/index"));
  await step("20-login", () => go("/pages/login/index"));
  await store("new");
  await step("21-new", () => tab("today"));
  await step("22-starter", () => go("/pages/starter/index"));
};
