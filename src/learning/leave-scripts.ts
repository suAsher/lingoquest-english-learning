/** Private editors may veto user navigation when their only draft is still in memory. */
export function canLeaveScripts(): boolean {
  return window.dispatchEvent(
    new Event("lingoquest:before-leave-scripts", { cancelable: true }),
  );
}
