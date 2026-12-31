/**
 * Checks the few warm-up answers that have one right order, such as directions to a gate.
 * Anything it cannot be sure about is left to the learner, so it never praises or scores.
 */
import { grammarSlip, slipText } from "./grammar";
import { claimOf } from "./stance";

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
const REORDER = /\b(?:after|before|until|once|when)\b/;

export interface Route {
  steps: readonly string[];
  gate?: number;
}

/**
 * The steps in the order the learner means. "Turn right first, then go straight" keeps the
 * spoken order, while "Turn right, but go straight first" turns it round. Null when unsure.
 */
function orderOf(words: string[], steps: readonly string[]): string[] | null {
  const at = (step: string) => words.indexOf(step);
  const spoken = [...steps].sort((a, b) => at(a) - at(b));
  const first = words.indexOf("first");
  if (first < 0 || first < at(spoken[0])) return spoken;
  if (first > at(spoken[spoken.length - 1])) return spoken.reverse();
  return words.indexOf("then", first) > first ? spoken : null;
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
  // "Don't turn right" tells what not to do.
  const denied = [
    ...text.matchAll(
      /\b(?:don't|do not|never|not) (?:(?:go|turn|walk|keep|take|the) ){0,3}(straight|left|right)\b/g,
    ),
  ].map(([, step]) => step);
  const said = words.filter((word) => word === "straight" || TURN.test(word));
  const against = route.steps.find(
    (step) =>
      denied.includes(step) &&
      said.filter((word) => word === step).length <=
        denied.filter((word) => word === step).length,
  );
  if (against)
    return `意思反了。要告诉对方${zh[against]}，你说的是不要${zh[against]}。`;
  if (!said.length)
    return words.length ? `走法说了吗？你要告诉对方先做什么、再做什么。` : null;
  const order = route.steps.map((step) => zh[step]).join("，再");

  const turn = route.steps.find((step) => TURN.test(step));
  const other = said.find((word) => TURN.test(word) && word !== turn);
  if (turn && other && !said.includes(turn))
    return `方向说反了。原句是${zh[turn]}，你说的是${zh[other]}。`;
  const missing = route.steps.filter((step) => !said.includes(step));
  if (missing.length)
    return `还少一步：${missing.map((step) => zh[step]).join("、")}。完整走法是先${order}。`;
  const spokenOrder = orderOf(words, route.steps);
  if (
    spokenOrder &&
    !REORDER.test(text) &&
    spokenOrder.some((step, i) => step !== route.steps[i])
  )
    return `顺序反了。应该先${order}，你先说的是${zh[spokenOrder[0]]}。`;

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

const DAYS: Record<string, string> = {
  monday: "周一",
  tuesday: "周二",
  wednesday: "周三",
  thursday: "周四",
  friday: "周五",
  saturday: "周六",
  sunday: "周日",
};

export interface Deadline {
  /** The verb that carries the promise, and the last day to keep it. */
  verb: string;
  by: string;
}

/** Whether a promise keeps its deadline: the day, and "by" rather than "after" or "not until". */
export function checkPromise(task: Deadline, answer: string): string | null {
  // "by Saturday, not Friday" promises Saturday.
  const text = claimOf(answer).toLowerCase().replace(/[’‘]/g, "'");
  const words = text.match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
  if (!words.length) return null;
  const due = DAYS[task.by];
  const days = words.filter((word) => DAYS[word]);
  const other = days.find((day) => day !== task.by);
  const late = /\b(?:not|n't)\b.*\buntil\b|\bwon't\b.*\buntil\b/.test(text);
  if (other && !days.includes(task.by))
    return `期限变了。要求是${due}前，你说的是${late ? "要等到" : ""}${text.includes(`next ${other}`) ? "下" : ""}${DAYS[other]}${late ? "才行" : ""}。`;
  if (
    days.includes(task.by) &&
    (late || new RegExp(`\\bafter\\s+(?:next\\s+)?${task.by}\\b`).test(text))
  )
    return `期限变了。要求是${due}前完成，你说的是${due}${late ? "才行" : "之后"}。用 by ${capital(task.by)}。`;
  const refuse = new RegExp(
    `\\b(?:won't|will not|can't|cannot|can not)\\s+(?:be able to\\s+)?${task.verb}\\b`,
  );
  const promise = new RegExp(
    `\\b(?:will|can|'ll|to|let me)\\s+(?:\\w+\\s+){0,2}${task.verb}\\b`,
  );
  if (refuse.test(text) && !promise.test(text.replace(refuse, " ")))
    return "意思反了。要求是承诺会确认，你说的是不会或不能确认。";
  if (!days.length) return `对方会想知道什么时候。你说清“${due}前”了吗？`;
  return null;
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** The check for a warm-up answer, when its scene has something that can be checked. */
export function checkScene(
  scene: { route?: Route; swapRoute?: Route; swapPromise?: Deadline },
  recall: boolean,
  answer: string,
): string | null {
  const route = recall ? scene.swapRoute : scene.route;
  const wrong = route
    ? checkRoute(route, answer)
    : recall && scene.swapPromise
      ? checkPromise(scene.swapPromise, answer)
      : null;
  const slip = wrong ? null : grammarSlip(answer);
  return slip ? slipText(slip) : wrong;
}
