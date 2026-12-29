const core = require("../../lib/core");
const api = require("../../lib/api");
const haptic = require("../../lib/haptic");
const guestKey = "lq.guestScripts.v1";
const readGuest = () => {
  const rows = wx.getStorageSync(guestKey) || [];
  if (!Array.isArray(rows)) throw new Error("本机讲稿无法读取，原稿已保留。");
  return rows.map(core.parseScriptDocument);
};
const decode = (value) => {
  try {
    return decodeURIComponent(value || "").trim();
  } catch {
    return String(value).trim();
  }
};
Page({
  data: { view: "list", cloud: false, items: [], busy: false, error: "", draft: false, guestItems: null, title: "", text: "" },
  async onLoad({ scene, mine } = {}) {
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
      this.edit({ title: lesson.title, text: own || lesson.text, study: core.emptyStudy() });
      this.setData({ sample: !own });
    }
    if (lesson && this.data.draft) this.setData({ error: "本机有未保存的讲稿，请先恢复或丢弃草稿。" });
    await this.load();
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
        ? (await api.request("/api/me/scripts")).items.map(core.parseScriptDocument)
        : readGuest();
      this.guard();
      this.items = items;
      this.setData({
        loaded: true,
        items: items.map((item) => {
          const flags = this.flags(item);
          const checked = flags.filter((f) => f.checked).length;
          return { id: item.id, title: item.title, note: flags.length + " 句" + (checked ? `，已自查 ${checked} 句` : "") };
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
  copy(e) {
    this.edit(this.guestRows[e.currentTarget.dataset.index]);
  },
  create() {
    this.edit({ title: "", text: "", study: core.emptyStudy() });
  },
  edit(item, requestId) {
    if (this.data.draft && !requestId) return this.setData({ error: "请先恢复并保存当前草稿，以免覆盖。" });
    this.base = item;
    this.requestId = requestId || api.uuid();
    this.setData({ view: "edit", title: item.title, text: item.text, sample: false, error: "" });
    this.top();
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
      const { item, requestId } = wx.getStorageSync(this.key);
      this.edit(item, requestId);
    } catch (error) {
      this.fail(error);
    }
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
      const item = { title, text, study: text === this.base.text ? this.base.study : core.emptyStudy() };
      wx.setStorageSync(this.key, { item, requestId: this.requestId });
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
      const clean = core.normalizeScriptInput(item);
      const requestId = this.requestId;
      let created;
      if (this.token) {
        created = core.parseScriptDocument(
          await api.request("/api/me/scripts", { method: "POST", data: { ...clean, requestId } }),
        );
        this.guard();
      } else {
        const rows = readGuest();
        created = rows.find((r) => r.id === requestId);
        if (!created) {
          if (rows.length >= 20) throw new Error("本机已存 20 篇，请先复制到账号中练习。");
          const now = new Date().toISOString();
          created = core.parseScriptDocument({ ...clean, id: requestId, revision: 1, createdAt: now, updatedAt: now });
          wx.setStorageSync(guestKey, [created, ...rows]);
        }
      }
      wx.removeStorageSync(this.key);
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
  flags(item) {
    return core.scriptSentences(item.text).map((sentence) => ({
      checked: core.hasPiece(item.study.sentenceChecks, sentence),
      focus: core.hasPiece(item.study.focusSentences, sentence),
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
      const sentence = core.scriptSentences(item.text)[this.data.index];
      const study = { ...item.study, [field]: core.togglePieces(item.study[field], sentence) };
      const clean = core.normalizeScriptInput({ ...item, study });
      let next;
      if (this.token) {
        next = core.parseScriptDocument(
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
        next = core.parseScriptDocument({ ...item, study, updatedAt: new Date().toISOString(), revision: item.revision + 1 });
        rows[i] = next;
        wx.setStorageSync(guestKey, rows);
      }
      this.current = next;
      if (this.items) this.items = this.items.map((r) => (r.id === item.id ? next : r));
      this.setData(this.marks(next));
      haptic.tap();
    } catch (error) {
      this.fail(error);
    } finally {
      this.setData({ busy: false });
    }
  },
  practice(item) {
    this.current = item;
    this.setData({
      view: "practice",
      ...this.marks(item),
      covered: false,
      title: item.title,
      lines: core.scriptSentences(item.text).map((sentence) => sentence.text),
      error: "",
    });
    this.show(0);
  },
  change(e) {
    this.show(Number(e.currentTarget.dataset.index));
  },
  /** The sentence being practised is at the top, above the list it was picked from. */
  show(index) {
    this.setData({ index, answer: "", feedback: "" });
    this.top();
  },
  top() {
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  cover() {
    this.setData({ covered: !this.data.covered });
  },
  answer(e) {
    this.setData({ answer: e.detail.value, feedback: "" });
  },
  check() {
    const { lines, index, answer } = this.data;
    try {
      const feedback = core
        .compareScript(lines[index], answer)
        .tokens.filter((t) => t.kind !== "match")
        .map((t) =>
          t.kind === "extra" ? "多了 " + t.actual : t.kind === "missing" ? "漏了 " + t.expected : t.actual + " → " + t.expected)
        .join(" · ");
      this.setData({ feedback: feedback || "文字一致。再试一次不看原文说出来。" });
    } catch (error) {
      this.fail(error);
    }
  },
  back() {
    const { busy, view, title, text } = this.data;
    if (busy) return;
    if (view === "practice") this.load();
    if (view === "edit" && (title || text) && !this.stage()) return;
    this.setData({ view: "list", error: "", ...this.drafted() });
    this.top();
  },
});
