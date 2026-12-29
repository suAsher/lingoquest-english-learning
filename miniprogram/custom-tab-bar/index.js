// The floating tab bar of iOS 26 and later. The system bar of WeChat cannot float.
const { tap } = require("../lib/haptic");

const TABS = [
  { route: "pages/today/index", text: "今天", icon: "today" },
  { route: "pages/vocab/index", text: "词汇", icon: "vocab" },
  { route: "pages/listen/index", text: "听读", icon: "listen" },
  { route: "pages/me/index", text: "我的", icon: "me" },
];
// Where the last tap leads. A bar that has just been created starts from there.
let going = -1;

/**
 * Every tab page has its own bar. The page tells its bar which one it is (lib/bar.js):
 * while pages change, the page stack can still name the previous page.
 */
Component({
  data: { tabs: TABS, selected: -1, hidden: false },
  lifetimes: { attached() { if (going >= 0) this.mark(going); } },
  methods: {
    mark(selected) {
      if (selected !== this.data.selected) this.setData({ selected });
    },
    stand(index) {
      this.own = index;
      this.mark(index);
    },
    open(event) {
      const { index } = event.currentTarget.dataset;
      if (index === this.own) {
        this.mark(index);
        return wx.pageScrollTo({ scrollTop: 0 });
      }
      // The tapped tab lights up at once. The page follows as soon as it is ready.
      this.mark(index);
      going = index;
      wx.switchTab({ url: "/" + TABS[index].route, fail: () => this.stand(this.own) });
      tap();
    },
  },
});
