const content = require("./content");

let player = null;
/** One shared player: starting a new clip stops the previous one. */
function play(path, onEnd) {
  if (!player) {
    player = wx.createInnerAudioContext({ useWebAudioImplement: false });
    player.obeyMuteSwitch = false;
  }
  player.stop();
  player.offEnded();
  player.offError();
  player.src = content.mediaUrl(path);
  if (onEnd) {
    player.onEnded(() => onEnd(true));
    player.onError(() => onEnd(false));
  }
  player.play();
}
function stop() {
  if (player) {
    player.offEnded();
    player.stop();
  }
}
/** Plays clips one after another; returns a function that cancels the rest. */
function playAll(paths, onLine, onDone) {
  let index = 0;
  let cancelled = false;
  const next = () => {
    if (cancelled) return;
    if (index >= paths.length) return onDone && onDone();
    onLine && onLine(index);
    play(paths[index], () => {
      index += 1;
      setTimeout(next, 250);
    });
  };
  next();
  return () => {
    cancelled = true;
    stop();
  };
}
module.exports = { play, stop, playAll };
