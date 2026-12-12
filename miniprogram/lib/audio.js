const content = require("./content");

let player = null;
let playback = 0;
/** One shared player: starting a new clip stops the previous one. */
function play(path, onEnd) {
  const ticket = ++playback;
  if (!player) {
    player = wx.createInnerAudioContext({ useWebAudioImplement: false });
    player.obeyMuteSwitch = false;
  }
  player.stop();
  player.offEnded();
  player.offError();
  player.src = content.mediaUrl(path);
  if (onEnd) {
    const finish = (ok) => {
      if (ticket !== playback) return;
      playback += 1;
      onEnd(ok);
    };
    player.onEnded(() => finish(true));
    player.onError(() => finish(false));
  }
  player.play();
}
function stop() {
  playback += 1;
  if (player) {
    player.offEnded();
    player.offError();
    player.stop();
  }
}
/** Plays clips one after another; returns a function that cancels the rest. */
function playAll(paths, onLine, onDone) {
  let index = 0;
  let cancelled = false;
  let timer;
  const next = () => {
    if (cancelled) return;
    if (!paths.length) return onDone && onDone(false);
    onLine && onLine(index);
    play(paths[index], (ok) => {
      if (cancelled) return;
      if (!ok) return onDone && onDone(false);
      index += 1;
      if (index === paths.length) return onDone && onDone(true);
      timer = setTimeout(next, 250);
    });
  };
  next();
  return () => {
    cancelled = true;
    clearTimeout(timer);
    stop();
  };
}
module.exports = { play, stop, playAll };
