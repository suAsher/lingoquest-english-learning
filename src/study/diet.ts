/**
 * What a diet rules out by name: somebody without dairy does not want cheese. Foods are only
 * compared with the diet that was agreed, and only what is asked for counts as asked for.
 */
import { sentencesIn } from "./answer-key";
import { stanceOf } from "./stance";

const words = (text: string) => text.split(" ");
const FOODS: Record<string, { zh: string; foods: string[] }> = {
  dairy: {
    zh: "乳制品",
    foods: words(
      "milk cheese butter cream yogurt yoghurt cheddar mozzarella parmesan custard",
    ),
  },
  meat: {
    zh: "肉",
    foods: words(
      "chicken beef pork lamb bacon ham sausage turkey duck steak meatball mince veal salami",
    ),
  },
  nuts: {
    zh: "坚果",
    foods: words(
      "peanut almond walnut cashew hazelnut pistachio pecan macadamia",
    ),
  },
};
/** Not everybody means the same by "no meat". */
const SEAFOOD = words("fish seafood shrimp prawn tuna salmon crab");
/** "oat milk" is no milk and "vegetarian sausage" is no meat. */
const INSTEAD =
  /\b(?:oat|soy|soya|almond|coconut|rice|cashew|peanut|nut|plant|plant[- ]based|vegan|vegetarian|veggie|dairy[- ]free|non[- ]dairy|lactose[- ]free|meat[- ]free|tofu) (milk|cheese|butter|cream|yogurt|yoghurt|chicken|beef|bacon|ham|sausages?|meatballs?|mince|steak|burger)\b/gi;
/** Wanted, and not only mentioned: "milk makes me sick". */
const WANTS =
  /\b(?:add|put|with|want|like|love|have|get|include|extra|use|order|take|more|some|bring|please|top)\b/i;
const MENTIONS =
  /\b(?:allerg\w*|sick|ill|react\w*|intoleran\w*|avoid|problem|bad for|check|if|whether|know|confirm|sure|contains?)\b/i;
const REMOVES =
  /\b(?:replace|remove|leave (?:out|off)|leave \w+(?: \w+)? (?:out|off)|hold|take (?:out|off)|skip)\b/i;
/** "No dairy, like milk or cheese" goes on ruling out. */
const EXAMPLES =
  /\b(dairy|meat|nuts?)( products?| food)?,? (?:like|such as|including|especially|for example|for instance),? /gi;
const ASKS = /\b(?:can|could|would|will|may) (?:you|i|we)\b/i;

const FOOD_WORDS = [
  ...new Set([
    ...Object.keys(FOODS).map((name) => name.replace(/s$/, "")),
    ...Object.values(FOODS).flatMap(({ foods }) => foods),
    ...SEAFOOD,
    "egg",
    "onion",
    "sugar",
    "salt",
    "ingredient",
    "product",
  ]),
].join("|");
/**
 * "No meat in the vegetable soup" rules out the meat and orders the soup: what stands after "in
 * the" is only where it should not be. A comma ends what the "no" reaches.
 */
const NOT_IN = new RegExp(
  `\\b((?:no|not|never|without|[a-z]+n['’]t)\\b(?: (?!in\\b|on\\b|with\\b|inside\\b)[a-z'’-]+){0,6}? (?:${FOOD_WORDS})s?(?: (?:or|and) (?:any )?[a-z]+| at all| products?| inside)?) (?=(?:in|on|inside|into|with) (?:the|my|our|your|this|that|a)\\b)`,
  "gi",
);
export const foodInPlace = (text: string) => text.replace(NOT_IN, "$1, ");

export interface DietCheck {
  /** What was asked for although the diet rules it out. */
  against: string[];
  /** Named in a way that leaves open whether it is wanted. */
  open: string[];
  zh: string;
}
export function checkDiet(diet: string, answer: string): DietCheck {
  const { zh, foods } = FOODS[diet] ?? { zh: diet, foods: [] };
  const against = new Set<string>();
  const open = new Set<string>();
  const parts = sentencesIn(answer.replace(/\?/g, "? ").replace(/\?/g, "¿."));
  for (const part of parts) {
    const question = part.includes("¿");
    const plain = part
      .replace(/¿/g, "")
      .replace(EXAMPLES, "$1 or ")
      .replace(INSTEAD, (whole) =>
        // "Almond milk" is no milk, but it is made of nuts.
        diet === "nuts" ? whole.split(" ")[0] : "",
      );
    // "Is there any milk in it?" is exactly what one should ask.
    if (question && (!ASKS.test(plain) || MENTIONS.test(plain))) continue;
    if (REMOVES.test(plain)) continue;
    const named = (list: string[]) =>
      list.filter((food) => ["yes", "both"].includes(stanceOf(plain, food)!));
    const wanted = WANTS.test(plain) && !MENTIONS.test(plain);
    for (const food of named(foods)) (wanted ? against : open).add(food);
    if (diet === "meat" && wanted)
      named(SEAFOOD).forEach((food) => open.add(food));
  }
  return {
    against: [...against],
    open: [...open].filter((food) => !against.has(food)),
    zh,
  };
}
