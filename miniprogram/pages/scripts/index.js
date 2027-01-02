const core = require("../../lib/core");
const judge = require("./judge");
const api = require("../../lib/api");
const haptic = require("../../lib/haptic");
const level = require("../../lib/level");
const guestKey = "lq.guestScripts.v1";
const readGuest = () => {
  const rows = wx.getStorageSync(guestKey) || [];
  if (!Array.isArray(rows)) throw new Error("本机讲稿无法读取，原稿已保留。");
  return rows.map(judge.parseScriptDocument);
};
const decode = (value) => {
  try {
    return decodeURIComponent(value || "").trim();
  } catch {
    return String(value).trim();
  }
};
/** "Touch it here." as "T____ i_ h___." */
const initials = (text) => text.replace(/[A-Za-z]+(?:['’][A-Za-z]+)*/g, (word) => word[0] + word.slice(1).replace(/[A-Za-z]/g, "_"));

Page({
  data: { modes: [{ id: "show", name: "显示原句" }, { id: "hint", name: "只留首字母" }, { id: "hide", name: "全部遮住" }], mode: "show", onlyFocus: false, view: "list", cloud: false, items: [], busy: false, error: "", draft: false, guestItems: null, title: "", text: "" },
  async onLoad({ scene, mine, open, begin } = {}) {
    const { token, user } = api.session();
    this.token = token;
    this.owner = token && user && user.id;
    if (token && !this.owner) return this.setData({ error: "请重新登录。" });
    this.key = "lq.scriptDraft." + (this.owner || "guest");
    this.setData({ cloud: Boolean(token), ...this.drafted() });
    const lesson = core.scenes.find((s) => s.id === scene);
    if (lesson && !this.data.draft) {
      // Nothing is stored until the learner edits or saves.
      const own = decode(mine);
      this.edit({ title: lesson.title, text: own || lesson.text, study: judge.emptyStudy() });
      this.setData({ sample: !own });
    }
    if (lesson && this.data.draft) this.setData({ error: "本机有未保存的讲稿，请先恢复或丢弃草稿。" });
    // Opened from the list: what it already holds is shown at once.
    const list = level.above();
    if (begin === "new") return this.create();
    if (begin === "draft") return this.recover();
    if (open && list && list.items) this.items = list.items;
    if (!this.items) await this.load();
    const picked = open && (this.items || []).find(({ id }) => id === open);
    if (picked) this.practice(picked);
  },
  onShow() {
    if (!level.returned(this) || this.data.view !== "list") return;
    this.setData(this.drafted());
    return this.load();
  },
  /** From the list: a page of its own, so the way back leads to the list. */
  visit(event) {
    const { how, index } = event.currentTarget.dataset;
    const [query, inPlace] = how === "new" ? ["begin=new", () => this.create()]
      : how === "draft" ? ["begin=draft", () => this.recover()]
      : ["open=" + encodeURIComponent(this.items[index].id), () => this.practice(this.items[index])];
    this.setData({ error: "" });
    level.down(this, "/pages/scripts/index?" + query, inPlace);
  },
  fail(error) {
    this.setData({ error: error.message });
  },
  /** Whether an unsaved draft is on this phone, and its title. */
  drafted() {
    const saved = wx.getStorageSync(this.key);
    return { draft: Boolean(saved), draftTitle: (saved && saved.item && saved.item.title) || "" };
  },
  guard() {
    const { token, user } = api.session();
    if (token !== this.token || (token && (!user || this.owner !== user.id)))
      throw new Error("账号已切换，请重新打开讲稿。");
  },
  async load() {
    try {
      this.guard();
      const items = this.token
        ? (await api.request("/api/me/scripts")).items.map(judge.parseScriptDocument)
        : readGuest();
      this.guard();
      this.items = items;
      this.setData({
        loaded: true,
        items: items.map((item) => {
          const flags = this.flags(item);
          const checked = flags.filter((f) => f.checked).length;
          const focus = flags.filter((f) => f.focus).length;
          const at = this.placeOf(item.id).index;
          return { id: item.id, title: item.title, note: `已自查 ${checked}/${flags.length} 句${focus ? `，重点 ${focus} 句` : ""}${at && at < flags.length ? `，上次练到第 ${at + 1} 句` : ""}` };
        }),
      });
    } catch (error) {
      this.fail(error);
    }
  },
  guests() {
    try {
      this.guard();
      this.guestRows = readGuest();
      this.setData({ guestItems: this.guestRows.map(({ id, title }) => ({ id, title })) });
    } catch (error) {
      this.fail(error);
    }
  },
  /** Which guest scripts were already copied into this account, by the id of the original. */
  imports() {
    const saved = wx.getStorageSync("lq.scriptImports." + (this.owner || "guest"));
    return saved && typeof saved === "object" ? saved : {};
  },
  /** The copy in the account: noted on this phone, or the very same words from another one. */
  copyOf(guest) {
    const noted = this.imports()[guest.id];
    return (this.items || []).find(({ id }) => id === noted) ||
      (this.items || []).find(({ title, text }) => title === guest.title && text === guest.text) || null;
  },
  copy(e) {
    const guest = this.guestRows[e.currentTarget.dataset.index];
    const begin = () => {
      this.target = null;
      this.edit(guest);
      this.source = guest.id;
    };
    const known = this.token && !this.data.draft ? this.copyOf(guest) : null;
    if (!known) return begin();
    const changed = known.text !== guest.text;
    wx.showActionSheet({
      alertText: `这篇已经复制到账号里了${changed ? "，账号里的那篇后来改过" : ""}。`,
      itemList: ["打开账号里的那篇", "另存为一份副本"],
      success: ({ tapIndex }) => (tapIndex === 0 ? this.practice(known) : begin()),
      fail: () => {},
    });
  },
  create() {
    this.target = null;
    this.source = null;
    this.edit({ title: "", text: "", study: judge.emptyStudy() });
  },
  edit(item, requestId) {
    if (this.data.draft && !requestId) return this.setData({ error: "请先恢复并保存当前草稿，以免覆盖。" });
    this.base = item;
    this.requestId = requestId || api.uuid();
    this.setData({ view: "edit", updating: false, title: item.title, text: item.text, sample: false, error: "" });
    this.top();
  },
  /** The saved script itself, not another copy of it. */
  editSaved() {
    const { current } = this;
    if (this.data.draft) return this.setData({ error: "本机还有一份没保存的草稿。请先回到列表，恢复或丢弃它。" });
    this.target = { id: current.id, revision: current.revision };
    this.source = null;
    this.edit(current);
    this.setData({ updating: true });
  },
  remove() {
    const { current } = this;
    wx.showModal({
      title: `删除「${current.title.slice(0, 20)}」？`,
      content: this.token ? "网页版里也会一起删除，删除后不能恢复。" : "讲稿只在这台设备上，删除后不能恢复。",
      confirmText: "删除",
      confirmColor: "#a3281a",
      success: async ({ confirm }) => {
        if (!confirm || this.data.busy) return;
        this.setData({ busy: true, error: "" });
        try {
          this.guard();
          if (this.token) await api.request("/api/me/scripts/" + current.id, { method: "DELETE", data: { expectedRevision: current.revision } });
          else wx.setStorageSync(guestKey, readGuest().filter(({ id }) => id !== current.id));
          this.current = null;
          if (level.up()) return;
          this.setData({ view: "list" });
          await this.load();
          this.top();
        } catch (error) {
          this.fail(error);
        } finally {
          this.setData({ busy: false });
        }
      },
    });
  },
  discard() {
    wx.showModal({
      title: "丢弃本机草稿？",
      content: "此操作只会删除这份未保存的草稿，已保存的讲稿不受影响。",
      confirmText: "丢弃草稿",
      success: ({ confirm }) => {
        if (!confirm) return;
        try {
          this.guard();
          wx.removeStorageSync(this.key);
          this.setData({ draft: false, error: "" });
        } catch (error) {
          this.fail(error);
        }
      },
    });
  },
  recover() {
    try {
      this.guard();
      const { item, requestId, target, source } = wx.getStorageSync(this.key);
      this.target = target || null;
      this.source = source || null;
      this.edit(item, requestId);
      this.setData({ updating: Boolean(target) });
    } catch (error) {
      this.fail(error);
    }
  },
  /** Anywhere on the line of the title, also where the box itself does not take the tap. */
  nameTap() {
    if (!this.data.busy && !this.data.naming) this.setData({ naming: true });
  },
  nameLeft() {
    this.setData({ naming: false });
  },
  input(e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value, error: "" });
    this.requestId = api.uuid();
    this.stage();
  },
  stage() {
    try {
      this.guard();
      const { title, text } = this.data;
      const item = { title, text, study: judge.carryStudy(this.base, text) };
      wx.setStorageSync(this.key, { item, requestId: this.requestId, ...(this.target ? { target: this.target } : {}), ...(this.source ? { source: this.source } : {}) });
      if (!this.data.draft) this.setData({ draft: true });
      return item;
    } catch (error) {
      this.setData({ error: "未能保存草稿，请先复制原文。" + error.message });
      return null;
    }
  },
  async save() {
    if (this.data.busy) return;
    const item = this.stage();
    if (!item) return;
    this.setData({ busy: true, error: "" });
    try {
      const clean = judge.normalizeScriptInput(item);
      const requestId = this.requestId;
      let created;
      const { target } = this;
      if (target && this.token) {
        created = judge.parseScriptDocument(
          await api.request("/api/me/scripts/" + target.id, { method: "PUT", data: { ...clean, expectedRevision: target.revision } }),
        );
        this.guard();
      } else if (target) {
        const rows = readGuest();
        const at = rows.findIndex(({ id }) => id === target.id);
        if (at < 0 || rows[at].revision !== target.revision) throw new Error("本机讲稿已变化，请返回列表重新打开。");
        created = judge.parseScriptDocument({ ...rows[at], ...clean, updatedAt: new Date().toISOString(), revision: target.revision + 1 });
        rows[at] = created;
        wx.setStorageSync(guestKey, rows);
      } else if (this.token) {
        created = judge.parseScriptDocument(
          await api.request("/api/me/scripts", { method: "POST", data: { ...clean, requestId } }),
        );
        this.guard();
      } else {
        const rows = readGuest();
        created = rows.find((r) => r.id === requestId);
        if (!created) {
          if (rows.length >= 20) throw new Error("本机已存 20 篇，请先复制到账号中练习。");
          const now = new Date().toISOString();
          created = judge.parseScriptDocument({ ...clean, id: requestId, revision: 1, createdAt: now, updatedAt: now });
          wx.setStorageSync(guestKey, [created, ...rows]);
        }
      }
      wx.removeStorageSync(this.key);
      if (this.source && this.token) {
        try {
          wx.setStorageSync("lq.scriptImports." + this.owner, { ...this.imports(), [this.source]: created.id });
        } catch (error) {
          // The same words are still recognised.
        }
      }
      this.target = null;
      this.source = null;
      this.setData({ draft: false });
      haptic.done();
      this.practice(created);
      await this.load();
    } catch (error) {
      this.fail(error);
    } finally {
      this.setData({ busy: false });
    }
  },
  pick(e) {
    this.practice(this.items[e.currentTarget.dataset.index]);
  },
  /** Sentences the learner put together, by the text before the wrong break. On this phone only. */
  joins() {
    const saved = wx.getStorageSync("lq.scriptJoins." + (this.owner || "guest"));
    return saved && typeof saved === "object" ? saved : {};
  },
  sentences(item) {
    return judge.scriptSentences(item.text, this.joins()[item.id]);
  },
  saveJoins(list) {
    const { [this.current.id]: _old, ...rest } = this.joins();
    try {
      wx.setStorageSync("lq.scriptJoins." + (this.owner || "guest"), list.length ? { ...rest, [this.current.id]: list } : rest);
    } catch (error) {
      return this.fail(error);
    }
    haptic.tap();
    const { index } = this.data;
    this.setData({ ...this.marks(this.current), lines: this.sentences(this.current).map((sentence) => sentence.text) });
    this.show(Math.min(index, this.data.lines.length - 1));
  },
  join() {
    const parts = this.sentences(this.current)[this.data.index].parts;
    this.saveJoins([...new Set([...(this.joins()[this.current.id] || []), parts[parts.length - 1]])].slice(-50));
  },
  split() {
    const parts = this.sentences(this.current)[this.data.index].parts;
    this.saveJoins((this.joins()[this.current.id] || []).filter((part) => !parts.includes(part)));
  },
  flags(item) {
    const all = judge.scriptSentences(item.text);
    return this.sentences(item).map((sentence) => ({
      checked: judge.wholeChecked(item.study.sentenceChecks, sentence, all),
      focus: judge.hasPiece(item.study.focusSentences, sentence),
    }));
  },
  marks(item) {
    const flags = this.flags(item);
    return {
      flags,
      marks: flags.map(({ checked, focus }) => [checked && "已自查", focus && "重点"].filter(Boolean).join(" · ")),
    };
  },
  async mark(e) {
    if (this.data.busy || !this.current) return;
    const field = e.currentTarget.dataset.field;
    if (!["sentenceChecks", "focusSentences"].includes(field)) return;
    this.setData({ busy: true, error: "" });
    try {
      this.guard();
      const item = this.current;
      const sentence = this.sentences(item)[this.data.index];
      const study = { ...item.study, [field]: judge.togglePieces(item.study[field], sentence, field === "sentenceChecks" ? !this.data.flags[this.data.index].checked : undefined) };
      const clean = judge.normalizeScriptInput({ ...item, study });
      let next;
      if (this.token) {
        next = judge.parseScriptDocument(
          await api.request("/api/me/scripts/" + item.id, {
            method: "PUT",
            data: { ...clean, expectedRevision: item.revision },
          }),
        );
        this.guard();
        if (next.id !== item.id) throw new Error("讲稿已变化，请返回列表重新打开。");
      } else {
        const rows = readGuest(),
          i = rows.findIndex((r) => r.id === item.id);
        if (i < 0 || rows[i].revision !== item.revision) throw new Error("本机讲稿已变化，请返回列表重新打开。");
        next = judge.parseScriptDocument({ ...item, study, updatedAt: new Date().toISOString(), revision: item.revision + 1 });
        rows[i] = next;
        wx.setStorageSync(guestKey, rows);
      }
      this.current = next;
      if (this.items) this.items = this.items.map((r) => (r.id === item.id ? next : r));
      this.setData(this.marks(next));
      this.place();
      haptic.tap();
    } catch (error) {
      this.fail(error);
    } finally {
      this.setData({ busy: false });
    }
  },
  practice(item) {
    this.current = item;
    // As it was left: what was covered stays covered.
    const { index: at, mode, onlyFocus, texts, text } = this.placeOf(item.id);
    this.setData({
      view: "practice",
      ...this.marks(item),
      mode,
      onlyFocus,
      title: item.title,
      lines: this.sentences(item).map((sentence) => sentence.text),
      error: "",
    });
    const { lines } = this.data;
    this.texts = { ...texts, ...(text && lines[at] ? { [lines[at]]: text } : {}) };
    this.show(at < lines.length ? at : 0);
  },
  /** The sentence each script was left at, on this phone. */
  places() {
    const saved = wx.getStorageSync("lq.scriptPlace." + (this.owner || "guest"));
    return saved && typeof saved === "object" ? saved : {};
  },
  /** Up to 0.51 only the number of the sentence was kept. */
  placeOf(id) {
    const saved = this.places()[id];
    const place = saved && typeof saved === "object" ? saved : { index: saved };
    return {
      index: Number.isInteger(place.index) ? place.index : 0,
      mode: ["hint", "hide"].includes(place.mode) ? place.mode : "show",
      onlyFocus: place.onlyFocus === true,
      // By its sentence, so that joining two others moves nothing. Up to 0.53 there was one for the script.
      texts: place.texts && typeof place.texts === "object" ? place.texts : {}, text: typeof place.text === "string" ? place.text : "",
    };
  },
  keepPlace() {
    const { index, mode, onlyFocus } = this.data;
    const texts = Object.fromEntries(Object.entries(this.texts || {}).slice(-40));
    try {
      wx.setStorageSync("lq.scriptPlace." + (this.owner || "guest"), { ...this.places(), [this.current.id]: { index, mode, onlyFocus, ...(Object.keys(texts).length ? { texts } : {}) } });
    } catch (error) {
      // It starts from the first sentence next time.
    }
  },
  toggleFocus() {
    const onlyFocus = !this.data.onlyFocus;
    this.setData({ onlyFocus });
    this.keepPlace();
    const { flags, index } = this.data;
    const first = flags.findIndex(({ focus }) => focus);
    if (onlyFocus && !flags[index].focus && first >= 0) this.show(first);
    else this.place();
  },
  change(e) {
    this.show(Number(e.currentTarget.dataset.index));
  },
  /** The sentence being practised is at the top, above the list it was picked from. */
  show(index) {
    this.setData({ index, answer: (this.texts || {})[this.data.lines[index]] || "", feedback: "", more: false });
    this.place();
    this.keepPlace();
    this.top();
  },
  /** What of each sentence may be seen, in the ticket and in the list below it alike. */
  place() {
    const { mode, lines, index, flags } = this.data;
    let { onlyFocus } = this.data;
    // The last key sentence is gone: an empty list would leave nothing to practise.
    if (onlyFocus && !flags.some(({ focus }) => focus)) {
      onlyFocus = false;
      this.setData({ onlyFocus });
      this.keepPlace();
      if (wx.showToast) wx.showToast({ title: "没有重点句了，已显示全部", icon: "none" });
    }
    const next = lines.findIndex((_, i) => i > index && (!onlyFocus || flags[i].focus));
    const joined = this.joins()[this.current.id] || [];
    this.setData({
      next,
      joinedHere: this.sentences(this.current)[index].parts.slice(0, -1).some((part) => joined.includes(part)),
      checkedCount: flags.filter(({ checked }) => checked).length,
      focusCount: flags.filter(({ focus }) => focus).length,
      seen: lines.map((text, i) => ({ text: mode === "show" ? text : mode === "hint" ? initials(text) : i === index ? "凭记忆写出这一句" : "已遮住", hidden: onlyFocus && !flags[i].focus })),
    });
  },
  setMode(e) {
    const { mode } = e.currentTarget.dataset;
    // What was said about the sentence quotes it. Covered, it is covered there as well, every time.
    this.setData({ mode, ...(this.data.feedback ? this.told(mode === "show") : {}) });
    this.keepPlace();
    this.place();
  },
  top() {
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  answer(e) {
    this.setData({ answer: e.detail.value, feedback: "", more: false });
    this.hold(e.detail.value);
  },
  /** What is written for this sentence stays with it until it is right. */
  hold(text) {
    const line = this.data.lines[this.data.index];
    const { [line]: _old, ...rest } = this.texts || {};
    this.texts = text.trim() ? { ...rest, [line]: text.slice(0, 2000) } : rest;
    this.keepPlace();
  },
  /** What the check said. While the sentence is covered nothing of it is quoted until it is asked for. */
  told(open) {
    const { text, quiet } = this.checked || { text: "", quiet: "" };
    return { feedback: open || !quiet ? text : quiet, more: !open && Boolean(quiet) };
  },
  showDiff() {
    this.setData(this.told(true));
  },
  /** An empty box and a covered sentence. What is marked and how far it got stays. */
  rewrite() {
    haptic.tap();
    this.setData({ answer: "", feedback: "", more: false, ...(this.data.mode === "show" ? { mode: "hide" } : {}) });
    this.hold("");
    this.place();
  },
  check() {
    const { lines, index, answer } = this.data;
    try {
      const { same, lines: off, notes, unsure } = judge.scriptReport(lines[index], answer);
      if (same) this.hold("");
      const text = same && unsure.length ? "其他都对上了。" + [...unsure, ...notes].join("；") + "。" : same ? [notes.length ? "和原句一致。" + notes.join("；") + "。" : "文字一致。", "再试一次不看原文说出来。"].join("") : [...off, ...unsure, ...notes].join(" · ");
      const quiet = off.length ? `还有 ${off.length} 处和原文不同。` : unsure.length ? "其他都对上了，有一处写法请对照意思核对。" : notes.length ? "和原文意思一致，只有写法不同。" : "";
      this.checked = { text, quiet };
      this.setData(this.told(this.data.mode === "show"));
    } catch (error) {
      this.fail(error);
    }
  },
  back() {
    const { busy, view, title, text } = this.data;
    if (busy) return;
    if (view === "edit" && (title || text) && !this.stage()) return;
    if (level.up()) return;
    if (view === "practice") this.load();
    this.setData({ view: "list", error: "", ...this.drafted() });
    this.top();
  },
});
