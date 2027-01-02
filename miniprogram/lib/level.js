/**
 * A list opens what is picked as a page of its own, by opening the same page again. WeChat's own
 * way back then leads one level up, to the very place the list or the text was left at.
 */
const stack = () => (typeof getCurrentPages === "function" ? getCurrentPages() : []);

/** The page right below, when it is the same page one level up. */
function above() {
  const pages = stack();
  const [below, top] = pages.slice(-2);
  return below && top && below.route === top.route ? below : null;
}

/** One level down. `inPlace` does it on this page when no other page can be opened. */
function down(page, url, inPlace) {
  page.left = true;
  wx.navigateTo({
    url,
    fail: () => {
      page.left = false;
      inPlace();
    },
  });
}

/** One level up, and what the page there is to do. False when there is none: this page shows it itself. */
function up(wanted) {
  const page = above();
  if (!page) return false;
  if (wanted) page.wanted = wanted;
  wx.navigateBack();
  return true;
}

/** All the way up to the first of these pages. */
function out(wanted) {
  const pages = stack();
  const top = pages.length - 1;
  let first = top;
  while (first > 0 && pages[first - 1].route === pages[top].route) first -= 1;
  if (first >= top) return false;
  pages[first].wanted = wanted;
  wx.navigateBack({ delta: top - first });
  return true;
}

/** True once for a page that is shown again after something was opened from it. */
function returned(page) {
  const { left } = page;
  page.left = false;
  return Boolean(left);
}

/** Back to 今天, also where a switch of tabs is refused. */
function today() {
  const url = "/pages/today/index";
  wx.switchTab({ url, fail: () => wx.reLaunch && wx.reLaunch({ url }) });
}
module.exports = { above, down, up, out, returned, today };
