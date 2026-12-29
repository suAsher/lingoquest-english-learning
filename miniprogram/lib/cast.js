// Who speaks in an episode, with portraits from the website. A page stays complete without them.
const content = require("./content");
const lesson = require("./lessons");

/** The people of one episode in the order they are first heard. */
function speakers(storyId, n) {
  const story = lesson("data/" + storyId);
  const episode = story && story.episodes.find((item) => item.n === n);
  if (!episode) return [];
  return [...new Set(episode.lines.map((line) => line.who))].map((id) => {
    const person = story.characters.find((item) => item.id === id);
    return { id, name: person ? person.name : id, photo: content.mediaUrl(`/media/cast/${storyId}-${id}.svg`) };
  });
}

module.exports = { speakers };
