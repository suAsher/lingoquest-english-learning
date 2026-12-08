const api = require("../../lib/api");
const core = require("../../lib/core");

Page({
  data: { session: null, scenario: null, text: "", busy: false, error: "", objectives: [], debrief: null, maxChars: 400, scrollTo: "" },
  onLoad(query) {
    this.id = query.id;
    this.load();
  },
  async load() {
    try {
      this.show(await api.request(`/api/me/roleplay/sessions/${encodeURIComponent(this.id)}`));
    } catch (error) {
      this.setData({ error: error.message });
    }
  },
  show(session) {
    const scenario = core.roleplayScenarios.find((item) => item.id === session.scenarioId);
    wx.setNavigationBarTitle({ title: scenario.titleZh });
    this.setData({
      session,
      scenario: { title: scenario.titleZh, goal: scenario.goalZh, partner: scenario.partner.name, expressions: scenario.keyExpressions },
      objectives: scenario.objectives.map((item) => ({ zh: item.zh, met: session.objectives[item.id] === "likely_met" })),
      debrief: session.debrief,
      scrollTo: `t${session.turns.length - 1}`,
    });
  },
  input(event) {
    this.setData({ text: event.detail.value });
  },
  async send() {
    const text = this.data.text.trim();
    if (!text || this.data.busy) return;
    this.setData({ busy: true, error: "" });
    try {
      const session = await api.request(`/api/me/roleplay/sessions/${encodeURIComponent(this.id)}/turns`, {
        method: "POST",
        data: { requestId: api.uuid(), expectedRevision: this.data.session.revision, text, source: "typed" },
      });
      this.setData({ text: "" });
      this.show(session);
    } catch (error) {
      // The typed text stays in the box so nothing is lost on a failed send.
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: false });
    }
  },
  async finish() {
    if (this.data.busy) return;
    this.setData({ busy: true, error: "" });
    try {
      this.show(
        await api.request(`/api/me/roleplay/sessions/${encodeURIComponent(this.id)}/finish`, {
          method: "POST",
          data: { requestId: api.uuid(), expectedRevision: this.data.session.revision },
        }),
      );
    } catch (error) {
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: false });
    }
  },
});
