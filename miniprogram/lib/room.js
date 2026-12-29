// A floating bar can grow: a hint, an error, a second button, the keyboard. The page always
// keeps exactly that much room below its last line, so nothing ends up behind the bar.
const GAP = 20;

/** Measures after every change of the page. Bind `room` as the padding of the page. */
function watch(page) {
  const set = page.setData;
  let timer = null;
  const measure = () => {
    timer = null;
    if (page.unloaded || !wx.createSelectorQuery) return;
    page.createSelectorQuery().select(".dock").boundingClientRect((bar) => {
      if (page.unloaded) return;
      const room = bar && bar.height ? Math.ceil(wx.getWindowInfo().windowHeight - bar.top + GAP) : 0;
      if (room !== (page.data.room || 0)) set.call(page, { room }, page.settled && page.settled.bind(page));
    }).exec();
  };
  page.setData = function (patch, done) {
    set.call(page, patch, done);
    if (!wx.createSelectorQuery || !page.createSelectorQuery) return;
    clearTimeout(timer);
    timer = setTimeout(measure, 60);
  };
}
module.exports = { watch };
