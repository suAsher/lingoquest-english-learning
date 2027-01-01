/**
 * Checks the last workplace task: a client asks for an earlier launch, and the learner explains
 * why not, offers a date and asks whether it is acceptable. Each part is checked on its own.
 * As with the invitation, only sentences that are understood as a whole can pass.
 */
import { datesInDigits, expandedSentence, sentencesIn } from "./answer-key";
import type { InviteVerdict } from "./invite-check";

export const NEGOTIATION = {
  /** Launch dates in June. */
  planned: 20,
  asked: 13,
  offer: 17,
  tested: 16,
  prompt:
    "客户 Fiona 发来消息：原定 6 月 20 日上线，她想提前一周，改到 6 月 13 日。测试要到 6 月 16 日才能做完，你最早能在 6 月 17 日上线。回复她。",
  parts: [
    {
      id: "reason",
      label: "说明原因",
      cue: "为什么不能提前到 6 月 13 日？",
      sample: "I'm sorry, but the testing won't be finished until June 16.",
    },
    {
      id: "date",
      label: "提出日期",
      cue: "你能做到的是哪一天？",
      sample: "We could launch on June 17.",
    },
    {
      id: "accept",
      label: "询问是否接受",
      cue: "问问她这样行不行。",
      sample: "Would that work for you?",
    },
  ],
} as const;
export type NegotiationPart = (typeof NEGOTIATION)["parts"][number]["id"];
export interface PartCheck {
  verdict: InviteVerdict;
  message: string;
}

const MONTH = "(?:june|jun)";
/** "June 17th", "the 17th", "17 June" and "6/17" all become "d17". */
function normalize(text: string): string {
  return expandedSentence(
    datesInDigits(text)
      .replace(/\b0?6\s*[/.-]\s*(\d{1,2})\b/g, " d$1 ")
      .replace(/\b(\d{1,2})\s*[/.-]\s*0?6\b/g, " d$1 "),
  )
    .replace(
      new RegExp(`\\b${MONTH} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b`, "g"),
      "d$1",
    )
    .replace(
      new RegExp(
        `\\b(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH}\\b`,
        "g",
      ),
      "d$1",
    )
    .replace(/\b(?:the )?(\d{1,2})(?:st|nd|rd|th)\b/g, "d$1")
    .replace(/\s+/g, " ")
    .trim();
}
const MONTHS =
  "january february march april may june july august september october november december".split(
    " ",
  );
/** "July 17", "17 July" and "7/17": a day in another month than June. */
function otherMonth(text: string): { month: number; day: number } | null {
  const said = datesInDigits(text).toLowerCase();
  const names = MONTHS.filter((name) => name !== "june")
    .map((name) =>
      name.length > 4 ? `${name.slice(0, 3)}(?:${name.slice(3)}|t)?` : name,
    )
    .join("|");
  const word =
    new RegExp(`\\b(${names})\\.? (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b`).exec(
      said,
    ) ??
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${names})\\b`)
      .exec(said)
      ?.map((part, i, all) => (i === 1 ? all[2] : i === 2 ? all[1] : part));
  if (word)
    return {
      month:
        MONTHS.findIndex((name) => name.startsWith(word[1].slice(0, 3))) + 1,
      day: Number(word[2]),
    };
  const figures = /\b(\d{1,2})\s*\/\s*(\d{1,2})\b/.exec(said);
  if (!figures) return null;
  const [month, day] = figures.slice(1).map(Number);
  return month !== 6 && day !== 6 && month <= 12 && day <= 31
    ? { month, day }
    : null;
}
const sentencesOf = (text: string) =>
  sentencesIn(text).map(normalize).filter(Boolean);
const whole = (source: string) => new RegExp(`^(?:${source})$`);

const HELLO =
  "(?:hi|hello|dear)(?: fiona)?|fiona|thanks|thank you|thank you for (?:your message|asking|letting (?:me|us) know|the update)|thanks for (?:your message|asking|letting (?:me|us) know|the update)|i understand(?: your (?:request|situation))?|i understand (?:why )?(?:that|this) (?:is important|matters)(?: to you)?";
const SORRY =
  "(?:(?:hi|hello|dear) fiona )?(?:(?:i am|we are) (?:very |really |so )?sorry|sorry|unfortunately|i am afraid|to be honest)(?: (?:but|that))?";
const OFTEN = "(?:please|fiona|thanks|thank you)";
const DANGLING =
  /\b(?:because|since|as|but|and|or|if|to|the|a|an|on|by|until|is|are|not|can|could|would|will|we|for|with)$/;

const EARLY =
  "(?:(?:on|by|for|before) d13|(?:a|one) week early|(?:a|one) week earlier|(?:that|so) (?:early|soon)|earlier|then)";
const REFUSE = `(?:(?:we|i) (?:can not|could not|will not be able to|are not able to|would not be able to) (?:launch|go live|release(?: it)?|deliver(?: it)?|finish|make it|do (?:it|that|this)|make d13|do d13)(?: ${EARLY})?|d13 is (?:not possible|too (?:early|soon|tight))(?: for us)?)`;

const TEST =
  "(?:(?:the|our) )?(?:(?:final|system|full) )?(?:testing|tests|test)";
const DONE = "(?:finished|done|complete|completed|ready|over)";
const BEFORE = "(?:until|till|before|by) (?:d16|d13|then|that (?:day|date))";
const REASON = [
  `${TEST} (?:is|are) (?:still )?not (?:yet )?${DONE}(?: yet)?`,
  `${TEST} will not be ${DONE} ${BEFORE}`,
  `${TEST} will (?:only )?be ${DONE} on d16`,
  `${TEST} (?:will )?(?:ends?|finish(?:es)?) on d16`,
  `${TEST} (?:will )?(?:takes?|lasts?|runs?|continues?) until d16`,
  `(?:we|the team|our team) (?:have|has|are|is) (?:still )?not (?:yet )?(?:finished|completed|done with|finishing) ${TEST}(?: yet)?`,
  `(?:we|the team|our team) (?:can not|will not|could not) (?:finish|complete) ${TEST} ${BEFORE}`,
  `(?:we|the team|our team) (?:still )?needs? (?:(?:a few|some|three|two|\\d) )?(?:more )?(?:days|time) (?:to (?:finish|complete)|for) ${TEST}`,
  `(?:we|the team|our team) (?:still )?needs? until d16 (?:to (?:finish|complete)|for) ${TEST}`,
  "(?:we|the team|our team) (?:are|is) still (?:testing|running tests)(?: (?:it|the (?:app|system|website|site|product)))?(?: until d16)?",
].join("|");
const REASON_LINE = whole(
  [
    `(?:(?:${SORRY}) )?(?:(?:because|since|as) )?(?:${REASON})(?: so ${REFUSE})?(?: ${OFTEN})?`,
    `(?:(?:${SORRY}) )?${REFUSE} (?:because|since|as) (?:${REASON})(?: ${OFTEN})?`,
  ].join("|"),
);
const REASON_FILL = whole(`${HELLO}|${SORRY}|(?:(?:${SORRY}) )?${REFUSE}`);

const LAUNCH =
  "(?:launch(?: (?:it|the (?:app|product|website|site)))?|go live|release (?:it|the (?:app|product))|deliver(?: it)?|finish(?: it)?|do(?: it)?|make(?: it)?|have it ready|get it ready|be ready|start|manage)";
const LAUNCHING =
  "(?:launching(?: it)?|going live|releasing it|delivering it|moving it to|a launch)";
const AT =
  "(?:on |by |for |to |as (?:early|soon) as |from |starting (?:on |from )?|no (?:earlier|sooner) than )?";
const INSTEAD =
  "(?:instead(?: of (?:d13|d20))?|rather than (?:d13|d20)|(?:but )?not (?:on |by )?(?:d13|d20)|at the earliest|if (?:that|it) (?:works|is (?:ok|okay|all right))(?: (?:for|with) you)?)";
const OFFER = whole(
  `(?:(?:${SORRY}|so|but|however) )?(?:${REFUSE} (?:but|so|however) )?(?:${[
    `(?:we|i) (?:can|could|would be able to|are able to|am able to|will be able to) ${LAUNCH} ${AT}d17`,
    `(?:how|what) about (?:${LAUNCHING} )?${AT}d17`,
    `(?:could|can|shall|may) we ${LAUNCH} ${AT}d17`,
    `(?:the |our )?(?:earliest|soonest|best)(?: possible)?(?: (?:date|day))?(?: (?:that )?(?:we|i) (?:can|could) (?:${LAUNCH}|offer))? (?:is|would be) d17`,
    `(?:i|we) (?:would )?(?:like to )?(?:suggest|propose|recommend) (?:that we )?(?:(?:${LAUNCHING}|${LAUNCH}) )?${AT}d17`,
    `(?:let us|we should) ${LAUNCH} ${AT}d17`,
    `(?:my|our) (?:suggestion|proposal) is d17`,
    `d17 (?:is|would be) (?:the earliest(?: (?:date|day))?(?: (?:that )?(?:we|i) can (?:${LAUNCH}|offer))?|possible(?: for us)?|our earliest (?:date|day))`,
    "it (?:can|could|will) be ready (?:on |by )?d17",
  ].join("|")})(?: ${INSTEAD})?(?: ${OFTEN})?`,
);

const NEW = "(?:that|this|it|d17|(?:the|this) (?:new )?(?:date|day|plan))";
const FINE =
  "(?:ok|okay|all right|alright|fine|good|acceptable|possible|convenient|reasonable)";
const YOU = "(?: (?:for|with|to|by) (?:you|your team|you and your team))?";
const ACCEPT = whole(
  `(?:(?:so|and|fiona) )?(?:${[
    `(?:would|does|will|could|can|do) ${NEW} (?:work|suit you|be ${FINE}|sound ${FINE}|works)${YOU}`,
    `(?:is|would) ${NEW} (?:be )?${FINE}${YOU}`,
    `(?:can|could|would) you (?:please )?(?:accept|agree to|agree with|live with|be (?:ok|okay|happy|fine) with) ${NEW}`,
    `(?:are you|would you be) (?:ok|okay|happy|fine|comfortable) with ${NEW}`,
    "what do you think(?: (?:about|of) (?:that|this|it|d17))?",
    `how (?:does|do) ${NEW} sound(?: to you)?`,
    `do you think ${NEW} (?:would |will |could )?(?:works?|be ${FINE}|is ${FINE})${YOU}`,
    `(?:please )?let me know (?:if|whether) ${NEW} (?:works|would work|is ${FINE}|suits you)${YOU}`,
  ].join("|")})(?: ${OFTEN})?`,
);
const ORDER =
  /\b(?:you (?:must|have to|need to|should) (?:accept|agree)|take it or leave it|(?:^|please )accept (?:it|this|that))\b/;

const unsure = (message: string): PartCheck => ({ verdict: "unsure", message });
const incomplete = (message: string): PartCheck => ({
  verdict: "incomplete",
  message,
});
const conflict = (message: string): PartCheck => ({
  verdict: "conflict",
  message,
});

const zhDay = (day: string | number) => `6 月 ${day} 日`;
/** The day a test is said to end on, where it is another one than the sixteenth. */
function otherTestDay(text: string): number | null {
  for (const [, before, way, day] of text.matchAll(
    new RegExp(
      `\\b${TEST}\\b((?:(?!\\bd\\d|\\bso\\b|\\bbut\\b) ?[a-z']+)*?) (until|till|on|by|before) d(\\d{1,2})\\b`,
      "g",
    ),
  )) {
    const on = Number(day);
    if (on === NEGOTIATION.tested) continue;
    if (way === "until" || way === "till" || way === "on") return on;
    // "Not done by June 13" is true, "not done by June 18" is not what was said.
    const not = /\b(?:not|never)\b/.test(before);
    if (not ? on > NEGOTIATION.tested : on < NEGOTIATION.tested) return on;
  }
  return null;
}

function checkReason(
  lines: string[],
  text: string,
  other: ReturnType<typeof otherMonth>,
): PartCheck {
  if (other)
    return conflict(
      `月份不对。测试到 6 月 16 日做完，你写的是 ${other.month} 月 ${other.day} 日。`,
    );
  if (
    /\b(?:we|i) (?:can|could|will) (?:launch|go live|make it|do it) (?:on|by) d13\b/.test(
      text,
    )
  )
    return conflict("这是答应了 6 月 13 日。先说明为什么做不到。");
  if (
    new RegExp(`\\b${TEST} (?:is|are) (?:already )?${DONE}\\b(?! on| by)`).test(
      text,
    )
  )
    return conflict("测试还没有做完，这句说成已经做完了。");
  const day = otherTestDay(text);
  if (day !== null)
    return conflict(
      `日期对不上。题目说测试到 ${zhDay(NEGOTIATION.tested)}才做完，你写的是 ${zhDay(day)}。把 ${day} 改成 ${NEGOTIATION.tested}。`,
    );
  if (
    lines.some((line) => REASON_LINE.test(line)) &&
    lines.every((line) => REASON_LINE.test(line) || REASON_FILL.test(line))
  )
    return { verdict: "pass", message: "原因说清楚了。" };
  if (lines.every((line) => REASON_FILL.test(line)))
    return incomplete("拒绝了，但还没说原因。测试什么时候能做完？");
  return unsure(
    /\btest/.test(text)
      ? "提到了测试，但这种写法系统认不准。自己看看：说清测试要到 6 月 16 日才做完了吗？"
      : "没看到测试（testing）。原因是测试要到 6 月 16 日才做完，你说的是这件事吗？",
  );
}

function checkDate(
  lines: string[],
  text: string,
  other: ReturnType<typeof otherMonth>,
): PartCheck {
  if (other)
    return conflict(
      `${other.day === NEGOTIATION.offer ? "月份不对" : "日期不对"}。你能做到的是 6 月 17 日，你写的是 ${other.month} 月 ${other.day} 日。`,
    );
  const dates = [...new Set(text.match(/\bd\d{1,2}\b/g) ?? [])];
  // The refusal and its reason may stand beside the offer.
  const fill = whole(`${HELLO}|${SORRY}|(?:(?:${SORRY}) )?${REFUSE}`);
  const not17 =
    /\b(?:can not|could not|will not|not able to|are not going to|do not want to)\b(?:(?!\b(?:but|so|we could|we can)\b)[^.])*\bd17\b/.exec(
      text,
    )?.[0];
  if (/\b(?:not|than|of) (?:on |by )?d17\b/.test(text) && dates.includes("d13"))
    return conflict(
      "日期说反了：这句选的是 6 月 13 日，排除了 6 月 17 日。你能做到的是 6 月 17 日。",
    );
  if (not17 && !/\b(?:until|till|before|earlier than)\b/.test(not17))
    return conflict(
      "意思反了：这句说的是 6 月 17 日不能上线。你要提议的是 6 月 17 日上线。",
    );
  if (not17)
    return incomplete(
      "听得出最早要到 6 月 17 日，但还不是提议。直接说你能做到什么，比如 We could launch on June 17.",
    );
  if (dates.length && !dates.includes("d17"))
    return conflict(
      `你能做到的是 6 月 17 日，你写的是 6 月 ${dates.map((day) => day.slice(1)).join("、")} 日。`,
    );
  if (
    lines.some((line) => OFFER.test(line)) &&
    lines.every(
      (line) => OFFER.test(line) || fill.test(line) || REASON_LINE.test(line),
    )
  )
    return { verdict: "pass", message: "日期和做法都说清楚了。" };
  if (!dates.length && /\b17\b/.test(text))
    return incomplete("17 是哪个月的？把月份也写上，比如 June 17。");
  if (
    !dates.length &&
    /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\bnext week\b/.test(text)
  )
    return incomplete(
      "写成几月几日，对方才不会弄错。你能做到的是 6 月 17 日。",
    );
  if (!dates.length) return incomplete("还没说是哪一天。");
  return unsure("看得出这是你提议的上线日期吗？");
}

function checkAccept(
  lines: string[],
  text: string,
  asked: string,
  other: ReturnType<typeof otherMonth>,
): PartCheck {
  if (other)
    return conflict(
      `${other.day === NEGOTIATION.offer ? "月份不对" : "日期不对"}。你在问 ${other.month} 月 ${other.day} 日行不行，你能做到的是 ${zhDay(NEGOTIATION.offer)}。`,
    );
  if (ORDER.test(text)) return incomplete("像是要求对方接受。换成询问的说法。");
  // Asking whether the day works that cannot be done asks for the wrong thing.
  const days = [
    ...text.matchAll(
      /(instead of |rather than |not |than )?(?:on |by )?\bd(\d{1,2})\b/g,
    ),
  ];
  const meant = days.filter(([, not]) => !not).map(([, , day]) => Number(day));
  const wrong = meant.find((day) => day !== NEGOTIATION.offer);
  if (wrong !== undefined && !meant.includes(NEGOTIATION.offer))
    return conflict(
      `日期对不上。你在问 ${zhDay(wrong)}行不行${
        wrong === NEGOTIATION.asked
          ? "，那是对方想要、你做不到的日子"
          : wrong === NEGOTIATION.planned
            ? "，那是原定的日子"
            : ""
      }。你能做到的是 ${zhDay(NEGOTIATION.offer)}，问这一天行不行。`,
    );
  const fill = whole(HELLO);
  if (
    lines.some((line) => ACCEPT.test(line)) &&
    lines.every((line) => ACCEPT.test(line) || fill.test(line))
  )
    return { verdict: "pass", message: "问得清楚，也有礼貌。" };
  return unsure(
    /\?/.test(asked)
      ? "是个问句，但这种问法系统认不准。自己看看：对方读了，知道你在问 6 月 17 日行不行吗？"
      : "看不出是在问。问对方 6 月 17 日行不行，比如 Would that work for you?",
  );
}

export function checkNegotiation(
  part: NegotiationPart,
  answer: string,
): PartCheck {
  if (!/[A-Za-z]/.test(answer)) return incomplete("用英文写这一句。");
  const lines = sentencesOf(answer);
  const text = lines.join(" ");
  const other = otherMonth(answer);
  const check =
    part === "reason"
      ? checkReason(lines, text, other)
      : part === "date"
        ? checkDate(lines, text, other)
        : checkAccept(lines, text, answer, other);
  // A clear mistake says more than "unfinished", and a match is never unfinished.
  return check.verdict !== "pass" &&
    check.verdict !== "conflict" &&
    (text.split(" ").length < 3 || DANGLING.test(lines[lines.length - 1]))
    ? incomplete("这句话还没说完，接着写完。")
    : check;
}
