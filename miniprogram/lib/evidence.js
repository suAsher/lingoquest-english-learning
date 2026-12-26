const core = require("./core");
const progress = require("./progress");

/** Records first tries and the help seen before them. Returns the state the page goes on with. */
module.exports = function note(store, state, events) {
  if (!events.length) return state;
  const now = new Date().toISOString();
  progress.record(store, events.map((event) => ({ t: "evidence", event, now })));
  return events.reduce((latest, event) => core.applyEvidence(latest, event, now), state);
};
