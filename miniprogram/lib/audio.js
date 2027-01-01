const content = require("./content");

const localAudio = require("./local-audio");

// How long a bundled clip may wait for its subpackage before the website is tried.
const PACKAGE_WAIT = 3000;

const RATES = [{ value: 1, label: "正常" }, { value: 0.8, label: "慢速" }, { value: 1.15, label: "加快" }];
const RATE = "lq.rate";

let player = null;
let playback = 0;

/** The chosen speed for every recording, kept on this phone. */
function rate() {
  try {
    return RATES.find((item) => item.value === Number(wx.getStorageSync(RATE))) || RATES[0];
  } catch (error) {
    // Unreadable storage must not keep a lesson silent.
    return RATES[0];
  }
}
/** One tap moves to the next speed and returns it. */
function nextRate() {
  const item = RATES[(RATES.indexOf(rate()) + 1) % RATES.length];
  wx.setStorageSync(RATE, item.value);
  return item;
}

function createPlayer() {
  // Lessons must be heard on an iPhone in silent mode too. WeChat ignores the
  // player's own obeyMuteSwitch property since base library 2.3.0.
  if (wx.setInnerAudioOption) wx.setInnerAudioOption({ obeyMuteSwitch: false });
  return wx.createInnerAudioContext({ useWebAudioImplement: false });
}

/** One shared player: starting a new clip stops the previous one. `speed` is for this clip only. */
function play(path, onEnd, speed = 0) {
  const ticket = ++playback;
  if (!player) player = createPlayer();
  player.stop();
  player.offEnded();
  player.offError();
  const tried = new Set();
  const finish = (ok) => {
    if (ticket !== playback) return;
    playback += 1;
    if (onEnd) onEnd(ok);
  };
  // The bundled copy first, then the website. A copy that arrives late still gets a turn.
  const next = () => {
    if (ticket !== playback) return;
    const src = [localAudio.file(path), content.mediaUrl(path)].find((item) => item && !tried.has(item));
    if (!src) return finish(false);
    tried.add(src);
    try {
      player.src = src;
      player.playbackRate = speed || rate().value;
      player.play();
    } catch (error) {
      next();
    }
  };
  player.onEnded(() => finish(true));
  player.onError(next);
  const download = localAudio.pending(path);
  if (!download) return next();
  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    next();
  };
  download.then(begin);
  setTimeout(begin, PACKAGE_WAIT);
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
module.exports = { play, stop, playAll, rate, nextRate, RATE };
