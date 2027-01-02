// Keep a page-local view of the account, including actions waiting for upload.
const progress = require("./progress");
const audio = require("./audio");
module.exports = {
  /** `known`: opened from a page that has loaded the record already, so nothing is waited for. */
  async initStudy(known = false) {
    this.store = progress.open();
    this.unsubscribe = progress.watch(this.store, (patch) =>
      this.setData(patch),
    );
    this.record = (known && progress.peek(this.store)) || (await progress.load(false, this.store)).progress;
  },
  saveStudy(ops) {
    progress.record(this.store, ops);
    return progress.retry(this.store);
  },
  retry() {
    return progress.retry(this.store);
  },
  onHide() {
    audio.stop();
  },
  onUnload() {
    this.onHide();
    if (this.unsubscribe) this.unsubscribe();
  },
};
