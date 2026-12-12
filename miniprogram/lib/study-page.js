// Keep a page-local view of the account, including actions waiting for upload.
const progress = require("./progress");
const audio = require("./audio");
module.exports = {
  async initStudy() {
    this.store = progress.open();
    this.unsubscribe = progress.watch(this.store, (patch) =>
      this.setData(patch),
    );
    const { progress: record } = await progress.load(false, this.store);
    this.record = record;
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
