/**
 * What does not go to plan in a real conversation: the other person did not hear, got it wrong,
 * or has to change something. One extra exchange after a reply, then the dialogue goes on with
 * the same facts. Everything is written in advance.
 */
import { conversationVariants } from "../conversation/content/shared";
import {
  conversationScenarios,
  createConversationContext,
  getConversationTurn,
} from "../conversation/content";
import type {
  ConversationChoice,
  ScenarioId,
  Slots,
  VariantId,
} from "../conversation/content-types";

export const TWISTS = ["again", "wrong", "change"] as const;
export type TwistKind = (typeof TWISTS)[number];

export interface Twist {
  kind: TwistKind;
  partner: string;
  intent: string;
  choices: ConversationChoice[];
}

const AGAIN = [
  "Sorry, I didn't catch that. Could you say it another way?",
  "Pardon? It's a bit noisy in here.",
  "Sorry, what was that?",
];

const reply = (
  id: string,
  labelZh: string,
  accepted: string[],
  updates: Slots = {},
): ConversationChoice => ({ id, labelZh, accepted, updates, next: null });
const correct = (labelZh: string, ...accepted: string[]) => [
  reply("correct", labelZh, accepted),
];

interface Moment {
  scene: ScenarioId;
  variant: VariantId;
  /** The turn that was just answered, and the facts after the answer. */
  node: string;
  slots: Slots;
  chosen: ConversationChoice;
  /** The other answers of that turn: what could be misheard. */
  others: ConversationChoice[];
}

/** The other person repeats something else than what was said. */
function wrong({
  scene,
  node,
  slots,
  others,
}: Moment): Omit<Twist, "kind"> | null {
  const other = others[0]?.updates;
  if (!other) return null;
  const intent = "对方听错了。纠正他，把你要的说清楚。";
  if (scene === "cafe" && (node === "order" || node === "stock"))
    return other.drink && slots.drink
      ? {
          partner: `${other.drink[0].toUpperCase()}${other.drink.slice(1)}, right?`,
          intent,
          choices: correct(
            "不对，说清楚你要哪种饮料",
            `No, ${slots.drink}, please.`,
            `Sorry, I said ${slots.drink}, not ${other.drink}.`,
          ),
        }
      : null;
  if (scene === "cafe" && node === "size")
    return {
      partner: `A ${other.size} one, right?`,
      intent,
      choices: correct(
        "不对，说清楚杯型",
        `No, a ${slots.size} one, please.`,
        `Sorry, I said a ${slots.size} one.`,
      ),
    };
  if (scene === "directions" && node === "destination")
    return {
      partner: `You're looking for the ${other.destination}, right?`,
      intent,
      choices: correct(
        "不对，说清楚目的地",
        `No, I'm looking for the ${slots.destination}.`,
        `Sorry, I said the ${slots.destination}, not the ${other.destination}.`,
      ),
    };
  if (scene === "appointment" && node === "time")
    return {
      partner: `So, ${other.time}, right?`,
      intent,
      choices: correct(
        "不对，说清楚时间",
        `No, at ${slots.time}`,
        `Sorry, I said ${slots.time}`,
      ),
    };
  if (scene === "appointment" && node === "place")
    return {
      partner: `At the ${other.place}, then?`,
      intent,
      choices: correct(
        "不对，说清楚地点",
        `No, at the ${slots.place}.`,
        `Sorry, I said the ${slots.place}, not the ${other.place}.`,
      ),
    };
  if (scene === "shopping" && node === "need")
    return {
      partner: `A ${other.color} one, right?`,
      intent,
      choices: correct(
        "不对，说清楚颜色",
        `No, the ${slots.color} one, please.`,
        `Sorry, I'd like ${slots.color}, not ${other.color}.`,
      ),
    };
  return null;
}

/** Something has changed on the other side since the reply. */
function change({
  scene,
  node,
  slots,
  chosen,
}: Moment): Omit<Twist, "kind"> | null {
  if (scene === "cafe" && node === "service" && slots.service === "for here")
    return {
      partner:
        "Sorry, all the tables are full now. Would you like it to go, or can you wait?",
      intent: "店里突然没有空位了。改成带走，或者说你愿意等。",
      choices: [
        reply(
          "to-go",
          "改成带走",
          ["That's fine. I'll take it to go.", "To go is fine, thank you."],
          { service: "to go" },
        ),
        reply("wait", "我可以等位", [
          "I can wait, thank you.",
          "No problem. I'll wait for a table.",
        ]),
      ],
    };
  if (scene === "directions" && node === "travel" && slots.method === "bus")
    return {
      partner:
        "Oh, wait. The buses aren't running today. What would you like to do?",
      intent: "公交车今天停运，只能走过去。告诉对方你的打算。",
      choices: [
        reply(
          "walk-instead",
          "那我走过去",
          ["Then I'll walk.", "That's okay. I'll walk instead."],
          { method: "walk" },
        ),
        reply(
          "thanks-walk",
          "谢谢提醒，我走路去",
          [
            "Thanks for telling me. I'll go on foot.",
            "Good to know. I'll walk there.",
          ],
          { method: "walk" },
        ),
      ],
    };
  if (
    scene === "appointment" &&
    node === "place" &&
    ["library", "cafe", "station"].includes(slots.place)
  )
    return {
      partner:
        "It might rain that day. Shall we wait inside or meet at the door?",
      intent: "那天可能下雨。说好在里面等，还是在门口见。",
      choices: [
        reply("inside", "在里面等", [
          "Let's wait inside.",
          "I'll wait for you inside.",
        ]),
        reply("door", "在门口见", [
          "Let's meet at the door.",
          "I'll see you at the door.",
        ]),
      ],
    };
  if (scene === "shopping" && node === "fit" && chosen.id === "fits")
    return {
      partner:
        "I'm sorry, the price tag was wrong. It's five dollars more. Is that okay?",
      intent: "价格标错了，要多付五美元。接受，或者说要再考虑一下。",
      choices: [
        reply("accept", "没关系，我还是要", [
          "That's okay. I still want it.",
          "Five dollars more is fine.",
        ]),
        reply("think", "我再考虑一下", [
          "I'd like to think about it first.",
          "Let me think about it for a moment.",
        ]),
      ],
    };
  return null;
}

export function talkTwist(
  kind: TwistKind,
  moment: Moment,
  line: string,
  turn = 0,
): Twist | null {
  if (!moment.chosen.next) return null;
  if (kind === "again") {
    const rest = moment.chosen.accepted.filter((text) => text !== line);
    return rest.length
      ? {
          kind,
          partner: AGAIN[turn % AGAIN.length],
          intent: "对方没听清。换个说法，再说一遍。",
          choices: [
            reply("again", `${moment.chosen.labelZh}（换个说法）`, rest),
          ],
        }
      : null;
  }
  const found = kind === "wrong" ? wrong(moment) : change(moment);
  return found && { kind, ...found };
}

/** Which kind a visit brings: none the first time, then each in turn. */
export const twistOf = (times: number): TwistKind | null =>
  times > 0 ? TWISTS[(times - 1) % TWISTS.length] : null;
/** Scenes where the other person can also be wrong or change something. */
export const TWIST_SCENES: ScenarioId[] = [
  "cafe",
  "directions",
  "appointment",
  "shopping",
];

/** Every twist that can come up, with the turn it follows. */
export function allTwists(): (Twist & { moment: Moment })[] {
  const found: (Twist & { moment: Moment })[] = [];
  for (const { id: scene } of conversationScenarios)
    for (const variant of conversationVariants) {
      const start = createConversationContext(scene, variant);
      const visit = (node: string, slots: Slots) => {
        const { choices } = getConversationTurn(scene, variant, node, slots)!;
        for (const chosen of choices) {
          if (!chosen.next) continue;
          const moment: Moment = {
            scene,
            variant,
            node,
            slots: { ...slots, ...chosen.updates },
            chosen,
            others: choices.filter((item) => item !== chosen),
          };
          for (const kind of TWISTS)
            for (const line of chosen.accepted) {
              const twist = talkTwist(kind, moment, line, found.length);
              if (twist) found.push({ ...twist, moment });
            }
          visit(chosen.next, moment.slots);
        }
      };
      visit(start.nodeId, start.slots);
    }
  return found;
}

/** Lines to record, next to those of the dialogues themselves. */
export const twistNarration = (): string[] => [
  ...new Set([
    ...AGAIN,
    ...allTwists().flatMap(({ partner, choices }) => [
      partner,
      ...choices.flatMap(({ accepted }) => accepted),
    ]),
  ]),
];

/** What a reply is judged by: its wordings, the other answers and what is settled by then. */
export interface TalkRule {
  /** What the turn was about, for practising one sentence later on its own. */
  about?: string;
  accepted: string[];
  others: string[];
  context: { scene: ScenarioId; slots: Slots; updates: Slots; partner: string };
}
let rules: Map<string, TalkRule> | undefined;
/** The rule of a sentence kept for practice before rules were kept with it. */
export function ruleOf(partner: string, line: string): TalkRule | null {
  wordingsOf(line);
  return rules!.get(`${partner}|${line}`) ?? null;
}

let known: Map<string, Set<string>> | undefined;
/**
 * Every published wording of the reply this line belongs to. A sentence practised again on its
 * own is judged exactly as in its dialogue.
 */
export function wordingsOf(line: string): string[] {
  if (!known) {
    known = new Map();
    rules = new Map();
    const groups = allTwists().flatMap(({ choices, moment }) => [
      ...choices.map(({ accepted }) => accepted),
      moment.chosen.accepted,
      ...moment.others.map(({ accepted }) => accepted),
    ]);
    for (const { id: scene } of conversationScenarios)
      for (const variant of conversationVariants) {
        const start = createConversationContext(scene, variant);
        const open: [string, Slots][] = [[start.nodeId, start.slots]];
        const seen = new Set<string>();
        for (const [node, slots] of open) {
          const key = node + JSON.stringify(slots);
          if (seen.has(key)) continue;
          seen.add(key);
          const turn = getConversationTurn(scene, variant, node, slots);
          for (const choice of turn?.choices ?? []) {
            groups.push(choice.accepted);
            for (const line of choice.accepted) {
              const name = `${turn!.partner}|${line}`;
              if (!rules.has(name))
                rules.set(name, {
                  about: turn!.intent,
                  accepted: choice.accepted,
                  others: turn!.choices
                    .filter((item) => item !== choice)
                    .flatMap(({ accepted }) => accepted),
                  context: {
                    scene,
                    slots: { ...slots, ...choice.updates },
                    updates: choice.updates,
                    partner: turn!.partner,
                  },
                });
            }
            if (choice.next)
              open.push([choice.next, { ...slots, ...choice.updates }]);
          }
        }
      }
    for (const group of groups)
      for (const text of group) {
        const all = known.get(text) ?? new Set([text]);
        group.forEach((other) => all.add(other));
        known.set(text, all);
      }
  }
  return [...(known.get(line) ?? [line])];
}
