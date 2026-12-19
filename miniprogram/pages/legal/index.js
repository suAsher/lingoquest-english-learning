const core = require("../../lib/core");
const api = require("../../lib/api");
const publicLabel = "项目公开反馈（请勿提交个人信息、密码或找回码）";

Page({
  data: { doc: null, publicFeedback: false },
  onLoad(query) {
    const source = core.legalDocuments[query.doc === "privacy" ? "privacy" : "terms"];
    const fill = (contact) => {
      const publicFeedback =
        contact === core.PUBLIC_FEEDBACK_URL || contact.startsWith(core.PUBLIC_FEEDBACK_URL + " ");
      const label = publicFeedback ? publicLabel : contact || "暂未公开";
      this.setData({
        publicFeedback,
        privacy: query.doc === "privacy",
        doc: {
          title: source.title,
          updated: source.updated,
          sections: source.sections.map((section) => ({
            heading: section.heading,
            paragraphs: section.paragraphs.map((p) => p.replace("{contact}", () => label)),
          })),
        },
      });
    };
    wx.setNavigationBarTitle({ title: source.title.replace("LingoQuest ", "") });
    fill("（正在读取）");
    return api.request("/api/config").then(
      (config) => fill(config.contact || ""),
      () => fill(core.PUBLIC_FEEDBACK_URL),
    );
  },
  copyFeedback() {
    if (!this.data.publicFeedback) return;
    wx.setClipboardData({
      data: core.PUBLIC_FEEDBACK_URL,
      fail: () => wx.showToast({ title: "复制失败，请重试", icon: "none" }),
    });
  },
});
