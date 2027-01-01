/**
 * Which written forms belong to one word: "bookings" and "booking", "went" and "gone", "bigger"
 * and "biggest". A form is never found by looking for letters inside another word.
 */

/** Base, then every form that is not regular. */
export const IRREGULAR: Record<string, string[]> = Object.fromEntries(
  "be am is are was were been being,beat beaten,become became,begin began begun,bite bit bitten,blow blew blown,break broke broken,bring brought,build built,burn burnt,buy bought,catch caught,choose chose chosen,come came,cut cutting,deal dealt,do does did done doing,draw drew drawn,dream dreamt,drink drank drunk,drive drove driven,eat ate eaten,fall fell fallen,feed fed,feel felt,fight fought,find found,fly flew flown flies,forget forgot forgotten,freeze froze frozen,get got gotten,give gave given,go went gone goes going,grow grew grown,hang hung,have has had,hear heard,hide hid hidden,hold held,keep kept,know knew known,lay laid,lead led,learn learnt,leave left,lend lent,lie lay lain lying,lose lost,make made,mean meant,meet met,pay paid,put putting,ride rode ridden,ring rang rung,rise rose risen,run ran,say said,see saw seen,sell sold,send sent,set setting,shake shook shaken,show shown,sing sang sung,sit sat,sleep slept,smell smelt,speak spoke spoken,spell spelt,spend spent,stand stood,steal stole stolen,stick stuck,swim swam swum,take took taken,teach taught,tear tore torn,tell told,think thought,throw threw thrown,understand understood,wake woke woken,wear wore worn,win won,write wrote written"
    .split(",")
    .map((verb) => verb.split(" "))
    .map(([base, ...forms]) => [base, forms]),
);
/** Plurals and degrees that follow no rule. */
const ODD: Record<string, string[]> = {
  child: ["children"],
  person: ["people"],
  man: ["men"],
  woman: ["women"],
  foot: ["feet"],
  tooth: ["teeth"],
  mouse: ["mice"],
  life: ["lives"],
  wife: ["wives"],
  knife: ["knives"],
  leaf: ["leaves"],
  half: ["halves"],
  shelf: ["shelves"],
  good: ["better", "best"],
  bad: ["worse", "worst"],
  far: ["farther", "farthest", "further", "furthest"],
  little: ["less", "least"],
  many: ["more", "most"],
  much: ["more", "most"],
};
/** Words that only look like a form of a shorter one. */
const OWN = new Set([
  "news",
  "thing",
  "during",
  "need",
  "seed",
  "feed",
  "speed",
  "bed",
  "red",
]);
/** Only these take "-er" and "-est", so that "number" is no form of "numb". */
const DEGREES = new Set(
  "angry big bright busy calm cheap clean clear close cold cool dark deep dirty dry early easy fair fast few fine full funny great happy hard healthy heavy high hot hungry kind large late lazy light long loud low lucky near new nice noisy old poor pretty quick quiet rich sad safe sharp short simple slow small soft soon strict strong sunny sweet tall thick thin tidy tight tired ugly warm weak wet wide wild windy wise young".split(
    " ",
  ),
);
const DOUBLES = /[aeiou][bdglmnprt]$/;
function stemsOf(base: string): string[] {
  const stems = [base];
  if (base.endsWith("e")) stems.push(base.slice(0, -1));
  if (/[^aeiou]y$/.test(base)) stems.push(`${base.slice(0, -1)}i`);
  if (DOUBLES.test(base)) stems.push(base + base.at(-1));
  return stems;
}

/** True when `word` is `base` or one of its regular or listed forms. */
export function isFormOf(word: string, base: string): boolean {
  if (word === base || word === `${base}'s`) return true;
  if (IRREGULAR[base]?.includes(word) || ODD[base]?.includes(word)) return true;
  if (base.length < 3 || OWN.has(word)) return false;
  return stemsOf(base).some(
    (stem) =>
      word.startsWith(stem) &&
      (["s", "es", "d", "ed", "ing"].includes(word.slice(stem.length)) ||
        (DEGREES.has(base) &&
          ["r", "st", "er", "est"].includes(word.slice(stem.length)))),
  );
}

/** What a written form can be a form of, the word itself first. */
export function basesOf(word: string): string[] {
  const found = new Set([word]);
  for (const list of [IRREGULAR, ODD])
    for (const [base, forms] of Object.entries(list))
      if (forms.includes(word)) found.add(base);
  if (!OWN.has(word)) {
    const [, stem, end] =
      /^(\w{2,}?)(ied|ies|ier|iest|ed|ing|es|s|er|est)$/.exec(word) ?? [];
    if (stem) {
      const guesses =
        end.startsWith("i") && end !== "ing"
          ? [`${stem}y`]
          : [
              stem,
              `${stem}e`,
              ...(/(.)\1$/.test(stem) ? [stem.slice(0, -1)] : []),
            ];
      for (const base of guesses)
        if (base.length > 2 && isFormOf(word, base)) found.add(base);
    }
  }
  return [...found];
}
/** One word in two forms. "bookings" and "booking" are, "booking" and "book" only as a verb. */
export const sameLexeme = (a: string, b: string) =>
  a === b || basesOf(a).some((base) => basesOf(b).includes(base));
