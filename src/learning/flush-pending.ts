/** Views register the tail of their write queue synchronously before worker activation. */
export async function flushPendingLearning(): Promise<boolean> {
  const writes: Promise<boolean>[] = [];
  window.dispatchEvent(new CustomEvent("lingoquest:prepare-update", {
    detail: { waitUntil: (pending: Promise<boolean>) => { writes.push(Promise.resolve(pending).catch(() => false)); } },
  }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.all(writes).then(results => results.every(Boolean)),
      new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 15000); }),
    ]);
  } finally { clearTimeout(timer); }
}
