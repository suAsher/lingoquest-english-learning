const barOf = (page) => page.getTabBar && page.getTabBar();

/** Which tab this page is. Called when it shows, and when it hides so that it waits in its own state. */
function stand(page, index) {
  const bar = barOf(page);
  if (bar && bar.stand) bar.stand(index);
}
/** WeChat always draws the tab bar above the page, so it steps aside for a sheet. */
function hideBar(page, hidden) {
  const bar = barOf(page);
  if (bar && bar.data.hidden !== hidden) bar.setData({ hidden });
}
module.exports = { stand, hideBar };
