export const FEED_SOUND_KEY = "lingoquest.feed.sound.v1";
export function loadFeedMuted(): boolean {
  try {
    return localStorage.getItem(FEED_SOUND_KEY) === "off";
  } catch {
    return false;
  }
}
export function saveFeedMuted(muted: boolean): boolean {
  try {
    localStorage.setItem(FEED_SOUND_KEY, muted ? "off" : "on");
    return true;
  } catch {
    return false;
  }
}
