/** Whether the fox may speak on Today. Kept in this browser. */
const KEY = "lingoquest.fox.off";
export function foxOff(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setFoxOff(off: boolean) {
  try {
    if (off) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // It stays as it is until the browser can store again.
  }
}
