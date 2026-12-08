const core = require("../../lib/core");
const api = require("../../lib/api");

Page({
  data: { doc: null },
  onLoad(query) {
    const source = core.legalDocuments[query.doc === "privacy" ? "privacy" : "terms"];
    const fill = (contact) =>
      this.setData({
        doc: {
          title: source.title,
          updated: source.updated,
          sections: source.sections.map((section) => ({
            heading: section.heading,
            paragraphs: section.paragraphs.map((p) => p.replace("{contact}", contact)),
          })),
        },
      });
    wx.setNavigationBarTitle({ title: source.title.replace("LingoQuest ", "") });
    fill("（正在读取）");
    api
      .request("/api/config")
      .then((config) => fill(config.contact || "请在网页版“我的账号”查看客服说明"))
      .catch(() => fill("请在网页版“我的账号”查看客服说明"));
  },
});
