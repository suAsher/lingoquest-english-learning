/**
 * Decides whether a typed message invites one person to a conference call on a given day.
 * It passes only sentences it can account for from start to end, and calls an answer wrong only
 * for a clear conflict or gap. Anything else stays open, because a mistaken "right" would later
 * be shown to the learner as progress.
 */
import { expandedSentence, sentencesIn } from "./answer-key";
import { claimOf, stanceOf } from "./stance";

export const INVITE_CONDITIONS = [
  { id: "who", label: "请对方本人", issue: "对象" },
  { id: "action", label: "参加", issue: "动作" },
  { id: "event", label: "电话会议", issue: "会议" },
  { id: "day", label: "日期", issue: "日期" },
  { id: "polite", label: "礼貌请求", issue: "语气" },
] as const;
export type InviteCondition = (typeof INVITE_CONDITIONS)[number]["id"];

export interface InviteTask {
  /** The person the message is written to. */
  to: string;
  /** English weekday, lower case. */
  day: string;
}
export type InviteVerdict = "pass" | "conflict" | "incomplete" | "unsure";
export interface InviteCheck {
  verdict: InviteVerdict;
  /** Conditions that are wrong or missing. */
  miss: InviteCondition[];
  /** Conditions that are right although the whole does not pass. */
  right?: InviteCondition[];
  message: string;
}

const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const DAY_ZH = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
export const dayZh = (day: string) => DAY_ZH[DAYS.indexOf(day)];
/** "Sat" and "sun" are words of their own, so only these short forms are read as days. */
const SHORT_DAYS: Record<string, string> = {
  mon: "monday",
  tue: "tuesday",
  tues: "tuesday",
  wed: "wednesday",
  thu: "thursday",
  thur: "thursday",
  thurs: "thursday",
  fri: "friday",
};

const DAY = `(?:${DAYS.join("|")})`;
const PART = "(?: (?:morning|afternoon|evening))?";
const WHEN = `(?:on |for |this |coming )*${DAY}${PART}`;
const SOFT = "(?:(?:please|possibly|maybe|perhaps|kindly|also) )*";

const LEAD =
  "(?:(?:i am|i was|we are|we were) (?:just )?wondering|i wonder|wondering)";
const GLAD =
  "(?:(?:i|we) would (?:really |very much )?(?:appreciate|love|like) it" +
  "|(?:i|we) would be (?:so |very |really )?(?:grateful|happy|glad)" +
  "|it would be (?:so |very |really )?(?:great|good|nice|lovely|wonderful|helpful|fantastic))";
const ABLE = "(?:able|free|available|willing|happy)";

/** Requests to the reader that a plain verb follows. */
const ASK = [
  `(?:could|can|would|will) you ${SOFT}(?:(?:be ${ABLE}|like|care) to )?${SOFT}`,
  `${LEAD} (?:if|whether) you (?:could|can|would|might) ${SOFT}(?:(?:be ${ABLE}|like) to )?`,
  `${LEAD} (?:if|whether) you (?:are|were|would be) ${ABLE} to `,
  "do you think you (?:could|can|would be able to|might be able to) ",
  "(?:would|is) it (?:be )?possible for you to ",
  "is there (?:any|a) chance (?:that )?you could ",
  `${GLAD} if you (?:could|can|would) ${SOFT}`,
  "(?:i|we) would (?:really )?(?:like|love) (?:for )?you to ",
  "(?:i|we) would (?:really )?(?:like|love) to invite you to ",
  "(?:may|could|can) i invite you to ",
  "i am (?:writing|messaging) to invite you to ",
  `are you ${ABLE} to `,
  "(?:would you )?please ",
].join("|");
const ASK_ING = `would you ${SOFT}mind `;
const INVITE_TO =
  "(?:(?:i|we) would (?:really )?(?:like|love) to invite you to |(?:may|could|can) i invite you to |i am (?:writing|messaging) to invite you to )";

const JOIN =
  "(?:join(?: in(?: on)?)?|attend|come(?: along)? to|be (?:on|in|at|part of)|dial in(?:to| to)|call in(?:to| to)|(?:hop|jump|get) on(?:to)?|participate in|take part in|sit in on|make it (?:to|on|onto|for))";
const JOINING =
  "(?:joining(?: in(?: on)?)?|attending|coming(?: along)? to|being (?:on|in|at|part of)|dialing in(?:to| to)|dialling in(?:to| to)|calling in(?:to| to)|(?:hopping|jumping|getting) on(?:to)?|participating in|taking part in|sitting in on)";

const KIND =
  "(?:(?:team|project|group|client|department|weekly|planning|sales|budget|staff|status|short|quick|brief|upcoming|scheduled) ){0,3}";
const CALL =
  "(?:conference call|phone conference|telephone conference|teleconference|phone meeting|telephone meeting|phone call|call)";
const OWNER = `(?:(?:the|our|a|my|this) )?(?:${DAY}(?:'s)?${PART}(?:'s)? )?`;
const EVENT = `${OWNER}${KIND}${CALL}`;

/** A day that belongs to the call itself, not to a report that is discussed on it. */
const DATED = new RegExp(
  `(?:^|\\b(?:on|this|coming|for) )(${DAY})(?:'s)?${PART}(?= |$)|\\b(${DAY})(?:'s)?${PART}(?:'s)? (?=${KIND}${CALL})`,
  "g",
);
const FEW = "(?: [\\w']+){1,6}";
/** What may follow the call. Anything else could change the request, so it is not passed. */
const TAIL = `(?: (?:${[
  WHEN,
  "(?:at|from|around) \\w+(?: \\d\\d)?(?: (?:am|pm|o'clock|thirty|fifteen))?",
  "in the (?:morning|afternoon|evening)",
  "with (?:us|me|the team|our team|the client|our client|the clients|our clients|[a-z]+(?: and [a-z]+)?)",
  `(?:about|to (?:discuss|talk about|go over|review|plan))${FEW}`,
  "if (?:possible|you can|you are (?:free|available|able)|you have (?:time|a moment)|that works(?: for you)?|it works(?: for you)?|that is (?:ok|okay|all right|convenient)(?: (?:for|with) you)?)",
  "(?:that )?we are (?:having|holding)",
  "please",
  "NAME",
  "thanks",
  "thank you",
].join("|")}))*`;

const START =
  "(?:(?:hi|hello|hey|dear) )?(?:NAME |there )?(?:good (?:morning|afternoon) )?(?:(?:excuse me|sorry to bother you|i hope you are (?:well|doing well)|hope you are (?:well|doing well)) )?(?:so )?";
const NOT = /\b(?:not|never|no|nobody|without|neither|nor)\b/;
/** Words that can turn the sentence around or bring in another person or plan. */
const RISKY =
  /\b(?:not|never|no|nobody|without|neither|nor|instead|unless|except|cancel\w*|skip\w*|miss|postpone\w*|reschedul\w*|mov(?:e|ed|ing)|ignore|kidding|actually|but|ask|tell|send|before|after|until|till|by|today|tomorrow|tonight|yesterday|last|next|every|week|weekend|rather|or|than)\b/;
const OTHER_ACTION =
  "(cancel|skip|miss|leave|postpone|reschedule|move|delay|decline|reject|avoid|end|stop|host|lead|run|chair|record|arrange|organi[sz]e|schedule|set up|prepare|change|push back)";
const ACTION_ZH: Record<string, string> = {
  cancel: "取消",
  skip: "不参加",
  miss: "错过",
  leave: "离开",
  postpone: "推迟",
  reschedule: "改期",
  move: "改期",
  delay: "推迟",
  "push back": "推迟",
  decline: "拒绝",
  reject: "拒绝",
};
const HAND_OVER =
  /\b(?:ask|tell|get|have|remind|invite|send|want) (?!me\b|us\b|you\b|it\b|a\b|an\b|the\b|to\b|time\b)(\w+)(?: \w+)? (?:to )?(?:join|attend|come|dial|call|participate|take)\b/;
const OTHERS =
  /\b(?:could|can|would|will|may|might) (i|he|she|they|someone|somebody|anyone|your \w+|\w+) (?:please |possibly )?(?:join|attend|come to|be on|dial|participate)\b/;
const DANGLING =
  /\b(?:if|whether|you|could|would|can|to|the|a|an|on|for|and|or|our|my|your|join|attend|invite|wondering|please|with|at|this|conference)$/;

const has = (text: string, source: string) =>
  new RegExp(`\\b(?:${source})\\b`).test(text);

/** Full weekday names, and the plain text the grammar works on. */
function normalize(text: string): string {
  return expandedSentence(text)
    .split(" ")
    .map((word) => {
      const bare = word.replace(/'s$/, "");
      const day = SHORT_DAYS[bare];
      return day ? day + word.slice(bare.length) : word;
    })
    .join(" ")
    .replace(/\be mail\b/g, "email");
}

/** One or two letters off a weekday. */
function misspelledDay(words: string[], day: string): boolean {
  return words.some((word) => {
    if (word.length < 5 || DAYS.includes(word) || word[0] !== day[0])
      return false;
    const row = Array.from({ length: day.length + 1 }, (_, i) => i);
    for (let i = 1; i <= word.length; i += 1) {
      let corner = row[0];
      row[0] = i;
      for (let j = 1; j <= day.length; j += 1) {
        const above = row[j];
        row[j] = Math.min(
          above + 1,
          row[j - 1] + 1,
          corner + Number(word[i - 1] !== day[j - 1]),
        );
        corner = above;
      }
    }
    return row[day.length] <= 2;
  });
}

const GREETED = /^\s*(?:[Hh]i|[Hh]ello|[Hh]ey|[Dd]ear)[\s,]+([A-Z][a-z]+)\b/;
const NOBODY = /^(?:There|All|Everyone|Everybody|Team|Folks|Guys|Good)$/;

interface Reading {
  /** The request reads as one to the reader to join a call, from its first to its last word. */
  whole: boolean;
  dates: string[];
}

/** Reads the message as "please join the call on that day", in the usual orders. */
function readInvite(sentences: string[], to: string): Reading {
  const start = START.replace("NAME", to.toLowerCase());
  const tail = TAIL.replace("NAME", to.toLowerCase());
  const own = [
    // "Could you join (us on Thursday for) the call …"
    `(?:${ASK})${JOIN} (?:us )?(?:${WHEN} )?(?:(?:for|on|in) )?${EVENT}`,
    `${ASK_ING}${JOINING} (?:us )?(?:${WHEN} )?(?:(?:for|on|in) )?${EVENT}`,
    `${INVITE_TO}${EVENT}`,
  ].join("|");
  const request = new RegExp(`^${start}(?:${WHEN} )?(?:${own})${tail}$`);
  const announced = new RegExp(
    `^${start}(?:there is|there will be|we have|we are having|we will have|i have|i am hosting|we are holding) ${EVENT}${tail}$`,
  );
  const followUp = new RegExp(
    `^(?:${ASK})(?:join(?: us| it| in)?|attend(?: it)?|make it|dial in|be there|come)${tail}$`,
  );

  const main = sentences.findIndex((sentence) => request.test(sentence));
  const notice = sentences.findIndex((sentence) => announced.test(sentence));
  const used =
    main >= 0
      ? [main]
      : notice >= 0 && followUp.test(sentences[notice + 1] ?? "")
        ? [notice, notice + 1]
        : [];
  if (!used.length) return { whole: false, dates: [] };

  const rest = sentences.filter((_, i) => !used.includes(i));
  const greeting = new RegExp(`^${start.trim()}$`);
  const read = used.map((i) => sentences[i]);
  const dates = read.flatMap((sentence) =>
    [...sentence.matchAll(DATED)].map((match) => match[1] ?? match[2]),
  );
  const daysNamed = read.join(" ").match(new RegExp(`\\b${DAY}`, "g")) ?? [];
  return {
    whole:
      !read.some((sentence) => RISKY.test(sentence)) &&
      // Every weekday must be the date of the call.
      daysNamed.length === dates.length &&
      rest.every(
        (sentence) =>
          greeting.test(`${sentence} `) ||
          (!RISKY.test(sentence) &&
            !has(sentence, `${DAY}|${CALL}|join|attend|you to|meeting`)),
      ),
    dates,
  };
}

/** A name other than the reader's, unless that person is only said to be there as well. */
function otherName(raw: string, to: string): boolean {
  return [...raw.matchAll(/\b[A-Z][a-z]+\b/g)].some(({ 0: word, index }) => {
    const before = raw.slice(0, index);
    return (
      word !== to &&
      !/(?:^|[.!?\n]\s*)$/.test(before) &&
      !/\b(?:with|and) $/i.test(before) &&
      !DAYS.includes(normalize(word)) &&
      !/^(?:Conference|Call|Thanks|Best|Regards|Zoom|Teams|Please|Could|Would|Can)$/.test(
        word,
      )
    );
  });
}

const labels = (miss: InviteCondition[]) =>
  miss
    .map((id) => INVITE_CONDITIONS.find((item) => item.id === id)!.issue)
    .join("、");

/** Each condition on its own, so that a wrong day does not hide what was said well. */
function rightParts(
  task: InviteTask,
  answer: string,
  miss: readonly InviteCondition[],
): InviteCondition[] {
  const sentences = sentencesIn(answer).map(normalize).filter(Boolean);
  const text = sentences.join(" ");
  const { whole } = readInvite(sentences, task.to);
  const days = text.match(new RegExp(`\\b${DAY}`, "g")) ?? [];
  const alone = !otherName(answer, task.to);
  const found: Record<InviteCondition, boolean> = {
    who:
      alone &&
      (whole ||
        GREETED.exec(answer)?.[1] === task.to ||
        answer.trim().startsWith(task.to)) &&
      !HAND_OVER.test(text),
    action:
      !NOT.test(text) && (whole || new RegExp(`\\b(?:${JOIN})\\b`).test(text)),
    event: has(text, CALL),
    day: days.length > 0 && days.every((day) => day === task.day),
    polite: whole || new RegExp(`(?:^|\\b)(?:${ASK}|${ASK_ING})`).test(text),
  };
  return INVITE_CONDITIONS.flatMap(({ id }) =>
    found[id] && !miss.includes(id) ? [id] : [],
  );
}

/** "On Tuesday, not Wednesday" names one day. Turned round, it names the other one. */
function ruledOut(task: InviteTask, answer: string) {
  const text = normalize(answer);
  const named = [...new Set(text.match(new RegExp(`\\b${DAY}`, "g")) ?? [])];
  const plain = named.reduce(
    (line, day) =>
      line.replace(
        new RegExp(`\\b(?:${[day, ...shortOf(day)].join("|")})\\b\\.?`, "gi"),
        day,
      ),
    answer,
  );
  const claim = claimOf(plain);
  const out = named.filter((day) => stanceOf(plain, day) === "no");
  const kept = named.filter((day) => !out.includes(day));
  // Only days may be left out of the message. "Not the call on Tuesday" stays as it is.
  const left = new Set(normalize(claim).split(" "));
  const gone = normalize(plain)
    .split(" ")
    .filter((word) => !left.has(word));
  const only = gone.every(
    (word) =>
      out.includes(word) ||
      /^(?:not|no|on|this|instead|of|rather|than|but|and|or|the|next|for)$/.test(
        word,
      ),
  );
  return out.length && kept.length && only ? { claim, out, kept } : null;
}
const shortOf = (day: string) =>
  Object.keys(SHORT_DAYS).filter((short) => SHORT_DAYS[short] === day);

export function checkInvite(task: InviteTask, answer: string): InviteCheck {
  const days = ruledOut(task, answer);
  if (days?.out.includes(task.day))
    return {
      verdict: "conflict",
      miss: ["day"],
      right: rightParts(task, days.claim, ["day"]),
      message: `日期说反了：这句约的是${days.kept.map(dayZh).join("、")}，排除了${dayZh(task.day)}。要约的是${dayZh(task.day)}。`,
    };
  return plainInvite(task, days?.claim ?? answer);
}
function plainInvite(task: InviteTask, answer: string): InviteCheck {
  const check = judgeInvite(task, answer);
  return check.verdict === "pass"
    ? check
    : { ...check, right: rightParts(task, answer, check.miss) };
}
function judgeInvite(task: InviteTask, answer: string): InviteCheck {
  const sentences = sentencesIn(answer).map(normalize).filter(Boolean);
  const text = sentences.join(" ");
  const wanted = dayZh(task.day);

  // 1. Clear conflicts with the task.
  const conflicts: { id: InviteCondition; message: string }[] = [];
  const greeted = GREETED.exec(answer)?.[1];
  const other = HAND_OVER.exec(text)?.[1];
  const actor = OTHERS.exec(text)?.[1];
  if (greeted && greeted !== task.to && !NOBODY.test(greeted))
    conflicts.push({
      id: "who",
      message: `这条消息是写给 ${task.to} 的，你写的是 ${greeted}。`,
    });
  else if (other || (actor && !["you", "we"].includes(actor)))
    conflicts.push({
      id: "who",
      message: "你希望谁本人参加？这句话说的不是对方。",
    });
  const act = new RegExp(`(?:^|\\b)(?:${ASK})${OTHER_ACTION}\\b`).exec(text);
  if (act)
    conflicts.push({
      id: "action",
      message: `这句话是请对方${ACTION_ZH[act[1]] ?? "做别的事"}，不是请对方参加。`,
    });
  else if (
    new RegExp(`(?:^|\\b)(?:${ASK})(?:not|never) ${JOIN}`).test(text) ||
    new RegExp(`\\b(?:please )?do not ${JOIN}`).test(text)
  )
    conflicts.push({
      id: "action",
      message: "这句话是请对方不要参加，意思相反了。",
    });
  const named = [
    ...new Set(text.match(new RegExp(`\\b${DAY}`, "g")) ?? []),
  ] as string[];
  if (named.length && !named.includes(task.day) && !NOT.test(text))
    conflicts.push({
      id: "day",
      message: `日期不对。要约的是${wanted}，你写的是${named.map(dayZh).join("、")}。`,
    });
  if (conflicts.length)
    return {
      verdict: "conflict",
      miss: conflicts.map(({ id }) => id),
      message: conflicts.map(({ message }) => message).join(""),
    };

  // 2. Everything that is asked for, in a sentence that is understood as a whole.
  const { whole, dates } = readInvite(sentences, task.to);
  const clean = whole && !otherName(answer, task.to);
  if (clean && dates.length && dates.every((day) => day === task.day))
    return {
      verdict: "pass",
      miss: [],
      message: "对象、动作、会议和日期都对，语气也合适。",
    };
  // 3. A sentence that breaks off.
  const last = sentences[sentences.length - 1] ?? "";
  if (
    (sentences.length === 1 && DANGLING.test(last)) ||
    text.split(" ").length < 4
  )
    return {
      verdict: "incomplete",
      miss: ["action", "event", ...(named.length ? [] : ["day" as const])],
      message: "这句话还没说完。请对方做什么、哪一天，都补上。",
    };
  if (misspelledDay(text.split(" "), task.day))
    return {
      verdict: "unsure",
      miss: [],
      message: `星期好像拼错了。要写的是${wanted}吗？`,
    };
  if (clean && !named.length)
    return {
      verdict: "incomplete",
      miss: ["day"],
      message: `还没说是哪一天。要约的是${wanted}。`,
    };
  const name = task.to.toLowerCase();
  const order = new RegExp(
    `^(?:(?:hi|hello|hey|dear) )?(?:${name} )?(?:you (?:must|should|have to|need to) )?${JOIN} (?:us )?(?:${WHEN} )?(?:(?:for|on|in) )?${EVENT}(?: ${WHEN})?$`,
  );
  if (sentences.length === 1 && order.test(text))
    return {
      verdict: "incomplete",
      miss: ["polite"],
      message: "意思说到了，但像在下命令。换成请求的说法。",
    };
  if (
    sentences.length === 1 &&
    new RegExp(`^(?:${ASK})join(?: us)?(?: ${WHEN})?$`).test(text)
  )
    return {
      verdict: "incomplete",
      miss: ["event"],
      message: "还没说请对方参加什么。",
    };
  return {
    verdict: "unsure",
    miss: [],
    message: has(text, CALL)
      ? "自查一下：是请对方本人参加吗？会议和日期说清楚了吗？"
      : "看不出是电话会议。对方读了，会知道要参加什么吗？",
  };
}

export const inviteIssues = labels;
