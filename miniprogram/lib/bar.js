// WeChat always draws the tab bar above the page, so it steps aside for a sheet.
module.exports = (page, hidden) => {
  const bar = page.getTabBar && page.getTabBar();
  if (bar && bar.data.hidden !== hidden) bar.setData({ hidden });
};
