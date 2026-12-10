import { afterEach } from "vitest";

// Pages keep their address in the URL (#/today, #/growth …). Tests in one file share a window,
// so each test starts again from the plain address, as a fresh visit would.
afterEach(() => {
  // Some suites run in plain Node, without a window.
  if (typeof window !== "undefined") window.history.replaceState(null, "", "/");
});
