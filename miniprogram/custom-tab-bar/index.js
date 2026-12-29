// The floating tab bar of iOS 26 and later. The system bar of WeChat cannot float.
const { tap } = require("../lib/haptic");

const TABS = [
  { route: "pages/today/index", text: "今天", icon: "today" },
  { route: "pages/vocab/index", text: "词汇", icon: "vocab" },
  { route: "pages/listen/index", text: "听读", icon: "listen" },
  { route: "pages/me/index", text: "我的", icon: "me" },
];

Component({
  data: { tabs: TABS, selected: -1, hidden: false },
  // Every tab page has its own bar, so it asks which page it stands on.
  lifetimes: { attached() { this.place(); } },
  pageLifetimes: { show() { this.place(); } },
  methods: {
    place(tries = 5) {
      const page = getCurrentPages().slice(-1)[0];
      const selected = TABS.findIndex(({ route }) => page && page.route === route);
      // The bar can be ready before its page is on the stack.
      if (selected < 0) return tries && setTimeout(() => this.place(tries - 1), 60);
      if (selected !== this.data.selected) this.setData({ selected });
    },
    open(event) {
      const { index } = event.currentTarget.dataset;
      if (index === this.data.selected) return wx.pageScrollTo({ scrollTop: 0 });
      tap();
      wx.switchTab({ url: "/" + TABS[index].route });
    },
  },
});
