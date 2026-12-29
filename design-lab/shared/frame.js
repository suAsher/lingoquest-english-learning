/*
 * 模拟小程序外框，并提供三套方案共用的工具。
 * CSS 变量：--status-h 状态栏高，--nav-h 导航内容区高 44px，--top 二者之和，--capsule-w 右侧避让 101px，--bottom 底部安全区。
 * 参数：?still=1 关闭动画（截图用），?sim=0 不画外框。
 */
(() => {
  const root = document.documentElement;
  const query = new URLSearchParams(location.search);
  const tall = innerHeight >= 780;
  const status = !tall ? 20 : innerHeight >= 850 ? 59 : 47;
  const set = (name, value) => root.style.setProperty(name, value);
  set("--status-h", status + "px");
  set("--nav-h", "44px");
  set("--top", status + 44 + "px");
  set("--capsule-w", "101px");
  set("--bottom", tall ? "34px" : "0px");
  if (query.get("still") === "1") root.classList.add("still");
  if (query.get("sim") !== "0")
    addEventListener("DOMContentLoaded", () => {
      const add = (name, html) => {
        const node = document.createElement("div");
        node.className = "sim " + name;
        node.setAttribute("aria-hidden", "true");
        node.innerHTML = html;
        document.body.append(node);
      };
      add("sim-status" + (tall ? "" : " small"), "<span>9:41</span><span>5G ▮</span>");
      add("sim-capsule", '<b style="letter-spacing:1px">•••</b><i></i><b style="font-size:17px">◉</b>');
      if (tall) add("sim-home", "");
    });

  /** 路由：today / listen / listen-answered / word / word-answered / done / growth */
  LQ.route = () => location.hash.slice(1) || "today";
  LQ.go = (name) => { location.hash = name; };
  LQ.onRoute = (render) => {
    const run = () => { LQ.player.stop(); render(LQ.route()); scrollTo(0, 0); };
    addEventListener("hashchange", run);
    run();
  };

  /** 真实课程音频，一句一个文件，和小程序现在的方式相同。 */
  let sound = null, turn = 0, rate = 1;
  const clip = (src, onEnd) => {
    const mine = ++turn;
    if (sound) sound.pause();
    sound = new Audio(src);
    sound.playbackRate = rate;
    sound.preservesPitch = true;
    const end = (ok) => { if (mine === turn) { turn++; onEnd && onEnd(ok); } };
    sound.onended = () => end(true);
    sound.onerror = () => end(false);
    sound.play().catch(() => end(false));
  };
  LQ.player = {
    /** 从第 from 句播到结尾。onLine(句号) 每句开始时调用，onEnd(是否完整播完) 结束时调用。 */
    episode(from, onLine, onEnd) {
      const lines = LQ.episode.lines;
      const next = (index) => {
        if (index >= lines.length) return onEnd && onEnd(true);
        onLine && onLine(index);
        clip(lines[index].audio, (ok) => (ok ? next(index + 1) : onEnd && onEnd(false)));
      };
      next(from);
    },
    line: (index, onEnd) => clip(LQ.episode.lines[index].audio, onEnd),
    file: (src, onEnd) => clip(src, onEnd),
    stop() { turn++; if (sound) sound.pause(); sound = null; },
    /** 0.8 / 1 / 1.15 */
    rate(value) { rate = value; if (sound) sound.playbackRate = value; },
    /** 当前句已播放的比例，0 到 1 */
    part: () => (sound && sound.duration ? sound.currentTime / sound.duration : 0),
  };
})();
