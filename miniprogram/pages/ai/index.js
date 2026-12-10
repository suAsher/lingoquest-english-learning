const api = require("../../lib/api");
const core = require("../../lib/core");

Page({
  data: { caps: null, consent: false, error: "", busy: "", groups: [], guest: false },
  onShow() {
    const pick = (category) =>
      core.roleplayScenarios
        .filter((item) => item.category === category)
        .map((item) => ({ id: item.id, title: item.titleZh, goal: item.goalZh, level: item.level, partner: item.partner.name }));
    this.setData({ groups: [{ title: "生活场景", items: pick("daily") }, { title: "职场场景", items: pick("work") }] });
    // Guests see the scenes and a way to sign in, not an error.
    const guest = !api.session().token;
    this.setData({ guest, error: "" });
    if (guest) return;
    api
      .request("/api/me/roleplay/capabilities")
      .then((caps) => this.setData({ caps }))
      .catch((error) => this.setData({ error: error.message }));
  },
  signIn() {
    wx.navigateTo({ url: "/pages/login/index" });
  },
  agree(event) {
    this.setData({ consent: event.detail.value.length > 0 });
  },
  async start(event) {
    const id = event.currentTarget.dataset.id;
    if (!this.data.consent || this.data.busy) return;
    this.setData({ busy: id, error: "" });
    try {
      // The opening line is fixed, so starting a conversation costs no model tokens.
      const session = await api.request("/api/me/roleplay/sessions", {
        method: "POST",
        data: { requestId: api.uuid(), scenarioId: id, consentVersion: this.data.caps.consentVersion },
      });
      wx.navigateTo({ url: `/pages/chat/index?id=${session.id}` });
    } catch (error) {
      this.setData({ error: error.message });
    } finally {
      this.setData({ busy: "" });
    }
  },
});
