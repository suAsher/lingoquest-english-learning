// Where a record or a suggestion leads, shared by the growth and the weekly page.
const core = require("./core");
const { practiceUrl } = require("./listen-action");
const { askReview } = require("./day");

/** `seen`: the English of the question stood on the page it is opened from. */
function openItem(item, record, seen) {
  if (!item) return;
  if (item.passage) {
    const wrong = core.wrongQuestions(item.passage, record.reader && record.reader.passages[item.passage]).length;
    wx.navigateTo({ url: "/pages/reader/index?id=" + item.passage + (wrong ? "&retry=1" : "") });
  } else if (item.review) {
    wx.navigateTo({ url: practiceUrl(item.review, record.listen) + (seen ? "&seen=1" : "") });
  }
}

function nextStep({ target }, record) {
  if (target.type === "challenge") wx.navigateTo({ url: "/pages/challenge/index" });
  else if (target.type === "reader") wx.navigateTo({ url: `/pages/reader/index?id=${target.id}&retry=1` });
  else if (target.type === "review") wx.navigateTo({ url: practiceUrl(target.review, record.listen) });
  else if (target.type === "listen" && target.id) wx.navigateTo({ url: "/pages/episode/index?main=1&id=" + target.id });
  else {
    if (target.type === "vocab" && target.review) askReview();
    wx.switchTab({ url: target.type === "vocab" ? "/pages/vocab/index" : "/pages/listen/index" });
  }
}

/** The number of new words a day chosen on the vocabulary page. */
function dailyWords() {
  const value = Number(wx.getStorageSync("lq.minutes"));
  return core.DAILY_WORDS.includes(value) ? value : 10;
}

module.exports = { openItem, nextStep, dailyWords };
