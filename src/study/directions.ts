/**
 * Checks the few warm-up answers that have one right order, such as directions to a gate.
 * Anything it cannot be sure about is left to the learner, so it never praises or scores.
 */
const TURN = /^(left|right)$/;
const NUMBERS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];
const zh: Record<string, string> = {
  straight: "直走",
  left: "左转",
  right: "右转",
};
/** "Turn left after going straight" gives the right order with the words reversed. */
const REORDER = /\b(?:after|before|until|once|first|when)\b/;

export interface Route {
  steps: readonly string[];
  gate?: number;
}

/** What to fix in the route, or null when nothing is clearly wrong. */
export function checkRoute(route: Route, answer: string): string | null {
  const text = answer.toLowerCase().replace(/[’‘]/g, "'");
  // "Is that right?" and "all right" are not turns.
  const words = (
    text
      .replace(/\b(?:that|this|it|all|is) right\b/g, " ")
      .match(/[a-z]+|\d+/g) ?? []
  ).map((word) => (word === "ahead" ? "straight" : word));
  const said = words.filter((word) => word === "straight" || TURN.test(word));
  if (!said.length) return null;
  const order = route.steps.map((step) => zh[step]).join("，再");

  const turn = route.steps.find((step) => TURN.test(step));
  const other = said.find((word) => TURN.test(word) && word !== turn);
  if (turn && other && !said.includes(turn))
    return `方向说反了。原句是${zh[turn]}，你说的是${zh[other]}。`;
  const missing = route.steps.filter((step) => !said.includes(step));
  if (missing.length)
    return `还少一步：${missing.map((step) => zh[step]).join("、")}。完整走法是先${order}。`;
  const positions = route.steps.map((step) => said.indexOf(step));
  if (
    positions.some((at, i) => i > 0 && at < positions[i - 1]) &&
    !REORDER.test(text)
  )
    return `顺序反了。应该先${order}，你先说的是${zh[said[0]]}。`;

  const gate = words.findIndex((word) => word === "gate");
  const spoken = gate >= 0 ? words[gate + 1] : undefined;
  const number = spoken
    ? /^\d+$/.test(spoken)
      ? Number(spoken)
      : NUMBERS.indexOf(spoken)
    : -1;
  if (route.gate !== undefined && number >= 0 && number !== route.gate)
    return `登机口是 ${route.gate} 号，你说的是 ${number} 号。`;
  return null;
}
