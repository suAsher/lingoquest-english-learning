const api = require("./api");

// Only the next page in this login session may collect the code. A redirect
// can outlive its source page, so keep it here, not in a URL or wx storage.
let pending = null;
const TTL = 30_000;

function current(owner) {
  if (!owner || !owner.token || !owner.id) return false;
  const { user, token } = api.session();
  return token === owner.token && user && user.id === owner.id;
}

function discard() {
  if (!pending) return;
  clearTimeout(pending.timer);
  pending = null;
}

function open(code, owner, replace) {
  if (!current(owner)) return;
  discard();
  const ticket = {};
  const fail = () => {
    if (!pending || pending.ticket !== ticket) return;
    discard();
    if (current(owner)) wx.showModal({
      title: "未能显示找回码",
      content: "密码已保存。如需新的找回码，请登录网页版，在「账号与安全」里重新生成。",
      showCancel: false,
      confirmText: "回到今天",
      success: () => wx.switchTab({ url: "/pages/today/index" }),
    });
  };
  const timer = setTimeout(discard, TTL);
  if (timer.unref) timer.unref(); // Do not keep the Node test process open.
  pending = { ticket, code, owner, timer, expires: Date.now() + TTL };
  const options = { url: "/pages/code/index", fail };
  try {
    if (replace) wx.redirectTo(options);
    else wx.navigateTo(options);
  } catch {
    fail();
  }
}

function take() {
  if (!pending) return null;
  const { code, owner, expires } = pending;
  discard();
  return Date.now() < expires && current(owner) ? { code, owner } : null;
}

module.exports = { open, take, current };
