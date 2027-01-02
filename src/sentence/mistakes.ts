/**
 * What is wrong in an answer to the practice of 中英拆句, in the words of the rule the lesson is
 * about. Two ways: the slips Chinese speakers typically make here, and, where the answer differs
 * from a right one only in a small word or a verb form, that very difference. A rule that also fits
 * one of the right answers of this practice says nothing.
 */
import { basesOf, sameLexeme } from "../listen/forms";

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9': ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const ADJECTIVES =
  "tired|busy|happy|free|hungry|thirsty|sick|ill|late|early|cold|hot|warm|expensive|cheap|shy|allergic|ready|sad|angry|difficult|easy|important|convenient|spicy|heavy|long|short|tall|old|young|sure|sorry|afraid";
const DAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)days?";
const CLOCK =
  "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d+)";
const SHORT =
  "cold|hot|warm|tall|short|long|old|young|big|small|cheap|fast|slow|late|early|cool|high|low|easy|busy|heavy|happy";
const NOT_ER: Record<string, string> = {
  expensiver: "more expensive",
  importanter: "more important",
  difficulter: "more difficult",
  beautifuler: "more beautiful",
  interestinger: "more interesting",
  gooder: "better",
  badder: "worse",
};
const VERBS =
  "take|go|turn|call|bring|ask|buy|drink|eat|see|watch|tell|give|make|do|get|come|know|learn|sleep|run|leave|find|meet|help|work|play|read|write|say|speak|visit|order|pay|use|try|sit|stay|stop|lock|close|open|live|drive|cook|have|send|move|change|practice|think";
const WHO = "i|you|he|she|it|we|they";
const THING = `(?:${WHO}|(?:this|that|these|those|the|my|your|his|her|our|their|a|an) \\w+)`;
const SPAN =
  "(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|many|\\d+)";
const UNIT = "(?:minutes?|hours?|days?|weeks?|months?|years?)";
const JOBS =
  "teacher|student|nurse|doctor|engineer|driver|cook|waiter|lawyer|manager|writer|singer|player|child|boy|girl|man|woman";
const beFor = (who: string) =>
  who === "i" ? "am" : /^(?:he|she|it)$/.test(who) ? "is" : "are";

interface Rule {
  test: RegExp;
  say: string | ((found: RegExpExecArray) => string);
  /** Only where every right answer has this, or one of them. */
  when?: RegExp;
  some?: RegExp;
  /** Only where a question is asked for. */
  question?: true;
}
const RULES: Rule[] = [
  {
    test: new RegExp(
      `^(?:${WHO}) (?:have|has) (?:a|an) .*\\bfor (?:${SPAN} ${UNIT}|a long time)$`,
    ),
    when: /\b(?:have|has)\b.*\b(?:had|been)\b|'ve\b/,
    say: "从过去一直持续到现在，要用现在完成时：have had / has had。",
  },
  {
    test: /(?<!\b(?:a|an) )\bhalf (hour|day|year)\b/,
    say: ([, unit]) =>
      `要有冠词：half ${unit === "hour" ? "an" : "a"} ${unit}。`,
  },
  {
    test: new RegExp(
      `^(?:${WHO}) (?:(?:one|two|three) (?:day|week|month|year)|long time)s? `,
    ),
    say: "多长时间放到句尾，前面加 for：for a month、for a long time。",
  },
  {
    test: /\b(?:am|are|is) (?:i|you|he|she|we|they) convenient\b|\b(?:i|you|he|she|we|they)(?: am| are| is|'m|'re|'s)? convenient\b/,
    say: "convenient 说的是时间或地点，不能说人。说时间合适：… is a good time for you / for me。",
  },
  {
    test: new RegExp(`\\b(do|does|did) (?:${WHO}) (don't|doesn't|didn't)\\b`),
    say: ([, aux, no]) =>
      `${aux} 和 ${no} 只留一个，否定的放在主语前面：${no.replace(/^./, (first) => first.toUpperCase())} …?`,
  },
  {
    test: new RegExp(
      `(?:^|\\b(?:think|but|and|if|because|although) )(?:${WHO}) not (?!to\\b)\\w+`,
    ),
    say: "动词的否定不能只加 not，要用 don't / doesn't，过去用 didn't。",
  },
  {
    test: /^not (?!\w+ing\b)\w+/,
    say: "叫别人不要做，用 Don't 开头。",
  },
  {
    test: new RegExp(
      `^(?!.*\\b(?:did|didn't|was|were|had)\\b)(?:${WHO}) (${VERBS})\\b.*\\b(yesterday|last (?:night|week|month|year)|ago)$`,
    ),
    say: ([, verb, time]) => `有 ${time}，动词要用过去式，不用 ${verb}。`,
  },
  {
    test: /\b(?:have|has|haven't|hasn't|'ve) (?:already |never |ever |just )?(knew|saw|went|did|came|ate|wrote|spoke|took|gave|drank|began|know|see|speak|watch|go|take|eat|learn|study)\b/,
    say: ([, verb]) => `have / has 后面要用过去分词，不用 ${verb}。`,
  },
  {
    test: new RegExp(
      `\\bdecided? (?:to )?(${VERBS}) (what|which|where|how)\\b`,
    ),
    say: ([, verb, asked]) =>
      `疑问词放在动词前面：decided ${asked} … to ${verb}。`,
  },
  {
    test: /^(learn|study|sleep|cook|run|read|speak|drive|swim|get up|go to bed)\b(?: \w+){0,5} (?:is|isn't|was)\b/,
    say: ([, verb]) =>
      `动词放在句首作主语，要加 ing 或者 to：To ${verb} … is …`,
  },
  {
    test: /\btomorrow (?:\w+(?:n't)? )?rains?\b/,
    say: "说天气时主语用 it：it rains tomorrow。",
  },
  {
    test: /\b(?:sky|weather) (?:is raining|rains)\b|^is (?:raining|snowing|getting)\b/,
    say: "说天气时要有主语，用 it：It is raining.",
  },
  {
    test: /\b(?:don't|doesn't) hope\b/,
    say: "hope 的否定放在后半句：I hope it doesn't …",
  },
  {
    test: /\b(?:likes?|loves?) (?:me|him|her|you|them|us) not\b/,
    say: "否定放在动词前面，用 don't / doesn't。",
  },
  {
    test: /\bfeels? not\b/,
    say: "否定放在动词前面：don't feel / doesn't feel。",
  },
  {
    test: /\ba without \w+ \w+/,
    say: "without 和它后面的词要放到名词后面，不放在前面。",
  },
  {
    test: /\bwant(?:s)? to \w+(?: \w+)? or not\b/,
    some: /\bwhether\b/,
    say: "“要不要”用 whether to …，不用 want … or not。",
  },
  {
    test: /\bif to \w+/,
    say: "“要不要做”用 whether to …，if 后面不能直接接 to。",
  },
  {
    test: /\b(likes?|loves?|gave|gives?|calls?|helps?) (i|he|they|we)\b/,
    say: ([, verb, who]) =>
      `${verb} 后面用宾格：${{ i: "me", he: "him", they: "them", we: "us" }[who]}。`,
  },
  {
    test: /\bthere (?:have|has)\b(?! been\b)/,
    say: "“某处有某物”用 there is / there are，不用 have。",
  },
  {
    test: /^(?:in|on) the \w+ (?:has|have)\b/,
    say: "“某处有某物”说 There is / There are …，地点放在后面。",
  },
  {
    test: new RegExp(`\\b(?:in|at) (${DAY})\\b`),
    say: ([, day]) =>
      `星期几前面用 on：on ${day.replace(/^./, (c) => c.toUpperCase())}。`,
  },
  {
    test: new RegExp(`\\bin (${CLOCK})(?: o'clock)?(?: every|$)`),
    say: ([, hour]) => `几点钟前面用 at：at ${hour}。`,
  },
  {
    test: new RegExp(`\\b(?:to|on) the next (?:${DAY}|week|month)\\b`),
    say: "next 加星期或月份，前面不用 the。",
  },
  {
    test: /\b(?:sings?|sang|plays?|played|speaks?|spoke|runs?|ran|works?|worked) (?:very |so |really |too )?good\b/,
    say: "说明动作做得怎么样用副词，good 要变成 well。",
  },
  {
    test: /\bfastly\b/,
    say: "fast 本身就是副词，没有 fastly。",
  },
  {
    test: new RegExp(`\\bfinish(?:ed)? (?:to )?(${VERBS})\\b`),
    say: ([, verb]) =>
      `finish 后面的动词要加 ing，不用 ${verb} 原形，也不用 to。`,
  },
  {
    test: /^if (?!.*\b(?:will|can|may|should|going|let's|would|could)\b)(?!.*'ll\b).*\b(?:i|we) (?!am\b|have\b)\w+/,
    when: /\bwill\b|'ll\b/,
    say: "if 从句用现在时，主句说将来的事，要用 will。",
  },
  {
    test: /\bis (?:i|he|she|we|they) (?:like|likes|love|loves|wrote|bought|watched|saw) \w+$/,
    say: "说明名词的话放在名词后面：the song I like。",
  },
  {
    test: /\bwish (?:that )?(?:\w+) can\b/,
    say: "wish 说的是和现在相反的愿望，用 could。",
  },
  {
    test: /\bwish (?:that )?(?:\w+) (?:went|go|brought|bring|know|knew)\b/,
    when: /\bhad\b/,
    say: "对过去的事感到后悔，wish 后面用 had 加过去分词。",
  },
  {
    test: /\bwish you (?:like|enjoy)\b/,
    some: /\bhope\b/,
    say: "可能实现的愿望用 hope，不用 wish。",
  },
  {
    test: /\blet (?:me|him|her|them|us) to\b/,
    say: "let 后面的动词不加 to。",
  },
  {
    test: /\bshould i sit$/,
    say: "坐车、坐地铁用 take，sit 是坐下。",
  },
  {
    test: /\ballergy (?:to|with|of)\b(?<!(?:an?|have|has|\w+) allergy \w+)|\bam allergy\b/,
    say: "am 后面用形容词 allergic：I am allergic to …",
  },
  {
    test: /\ballergic (?:with|of|for|from)\b/,
    say: "allergic 固定和 to 一起用。",
  },
  {
    test: /\b(?:am|is|are|was|were) (?:\w+ )?(tire|bore|excite|interest|surprise|worry)$|\b(?:am|is|are|was|were) (?:you |he |she |they )(tire|bore|excite|interest|surprise|worry)\b/,
    say: ([, one, other]) =>
      `说人的感觉，${one ?? other} 要变成 ${(one ?? other).replace(/y$/, "i").replace(/e$/, "")}ed。`,
  },
  {
    test: new RegExp(
      `^(?!.*\\b(?:have|has|had|haven't|hasn't|been|did|didn't)\\b)(?!.*'ve\\b).*\\bfor (?:${SPAN} ${UNIT}|a long time)$`,
    ),
    when: /\b(?:have|has|haven't|hasn't)\b|'ve\b/,
    say: "从过去一直持续到现在，要用现在完成时：have / has 加过去分词。",
  },
  {
    test: new RegExp(
      `^(?:\\w+ )?(do|does|did)(?:n't)? (${WHO}) (?:very |so |too )?(${ADJECTIVES})\\b`,
    ),
    say: ([, aux, who, adjective]) =>
      `${adjective} 是形容词，提问用 be，不用 ${aux}：${aux === "did" ? (/^(?:i|he|she|it)$/.test(who) ? "Was" : "Were") : beFor(who).replace(/^./, (c) => c.toUpperCase())} ${who === "i" ? "I" : who} ${adjective} …?`,
  },
  {
    test: new RegExp(
      `(?:^|\\b(?:if|when|because|although|but|so|and|that) )(${WHO}) (?:almost |nearly |very |so |too |always )?(${ADJECTIVES})\\b`,
    ),
    say: ([, who, adjective]) =>
      `${adjective} 是形容词，前面要有 be：${who === "i" ? "I" : who} ${beFor(who)} ${adjective}（说过去用 was / were）。`,
  },
  {
    test: new RegExp(
      `^(?!.*\\b(?:know|ask|asked|wonder|sure|tell|told) (?:\\w+ )?if\\b).*\\bif (?:${THING} (?:will|won't)|(?:i|you|he|she|it|we|they)'ll)\\b`,
    ),
    say: "这里的 if 说的是条件。条件从句说将来的事，也用一般现在时，不用 will。",
  },
  {
    test: /\b(?:although|though)\b.*\bbut\b/,
    say: "although 已经表示“虽然……但是”，后半句不能再加 but。两个词留一个。",
  },
  {
    test: new RegExp(`\\bbecause\\b.*\\bso (?:${THING})\\b`),
    say: "because 和 so 不能连接同样两个分句。两个词留一个。",
  },
  {
    test: new RegExp(`(?:\\b(?:am|is|was)|'m|'s) (${JOBS})\\b`),
    say: ([, noun]) =>
      `${noun} 是可数名词，单数前面要有冠词：${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun}。`,
  },
  {
    test: /\ba (apple|umbrella|hour|egg|orange|engineer|office|email|idea|island|aunt|uncle|old|easy|interesting|important|english|expensive|exam|answer|address|apartment)\b/,
    say: ([, word]) => `${word} 开头读元音，前面用 an，不用 a。`,
  },
  {
    test: new RegExp(
      `\\b(can|could|should|must|will|may) (?:(?:${WHO}) )?to [a-z]+`,
    ),
    say: ([, modal]) => `${modal} 后面直接用动词原形，不加 to。`,
  },
  {
    test: new RegExp(
      `\\b(do|does|did)(?:n't)? (?:${WHO}) (can|should|must|will)\\b`,
    ),
    say: ([, aux, modal]) =>
      `有 ${modal} 就不用 ${aux}。提问时把 ${modal} 放到主语前面。`,
  },
  {
    test: /\bhow long time\b/,
    say: "how long 已经是“多长时间”，后面不加 time。",
  },
  {
    test: /\bhow much money\b/,
    say: "问价格用 How much is …? 不用说 money。",
  },
  {
    test: /^(?:excuse me )?how to\b/,
    say: "how to 开头不是完整的问句。问路说 How do I get to …?",
  },
  {
    test: new RegExp(
      `^(?:excuse me )?(how much|how many|how long|how|where|when|why|which (?!should|do|does|did|can|is|are)\\w+|what|what (?!is|are|was|were|do|does|did|can|could|should|would|will|has|have)\\w+) ${THING}(?: |$)`,
    ),
    say: ([, asked]) =>
      `直接提问时，${asked} 后面先放 be 或助动词（is、do、should 等），再放主语。`,
    question: true,
  },
  {
    test: /^which (?:should|do|does|can|is|are)\b.*\b(?:bus|line|stop|dish|train|color|one)$/,
    say: "which 和它说明的名词不能分开，要一起放到句首：Which line …?",
  },
  {
    test: /\b(for|to|with|from|about|of|by|at) (i|she|he|they|we)$/,
    say: ([, word, who]) =>
      `${word} 后面用宾格：${{ i: "me", she: "her", he: "him", they: "them", we: "us" }[who]}。`,
  },
  {
    test: /\b(this|that) (pants|trousers|shoes|glasses|apples|jeans|keys)\b/,
    say: ([, word, noun]) =>
      `${noun} 是复数，前面用 ${word === "this" ? "these" : "those"}，后面用 are。`,
  },
  {
    test: /\b(?:is|was) (?:these|those)\b|\b(?:are|were) (?:this|that)\b/,
    say: "these、those 是复数，用 are；this、that 是单数，用 is。",
  },
  {
    test: new RegExp(
      `\\b(?:know|ask|asked|wonder|tell|told|understand)(?: me| him| her| us| them| you)? (?:if |whether )?(?:am|is|are|was|were|do|does|did|can|will) (?:${WHO}|there)\\b`,
    ),
    say: "这不是直接提问。用 if 或疑问词连接，后面先说主语，再说动词，比如 if he is。",
  },
  {
    test: new RegExp(
      `\\b(?:know|understand|tell me) (?:where|when|why|what|how) (?:is|are|was|were|do|does|did|can|will) (?:${THING})\\b`,
    ),
    say: "问题放进句子里以后，用正常语序：疑问词、主语、动词，比如 where he lives。",
  },
  {
    test: new RegExp(`\\bsince (${SPAN} ${UNIT})\\b(?! ago)`),
    say: ([, span]) =>
      `${span} 是一段时间，前面用 for。since 后面放开始的时间点。`,
  },
  {
    test: /\b(?:have|has|'ve)(?: you| he| she| they)? gone to\b/,
    when: /\bbeen to\b/,
    say: "have gone to 是去了还没回来。说有过这个经历，用 have been to。",
  },
  {
    test: /\beat(?:s|ing)?\b.*\b(?:medicine|pills?)\b/,
    say: "吃药用 take，不用 eat。",
  },
  {
    test: /\btimes (?:one|in one|every one) (day|week|month|year)\b/,
    say: ([, unit]) => `“一天几次”“一周几次”用 a：times a ${unit}。`,
  },
  {
    test: /\b(?:should|must|can|will|need to) more (?!\w+ly\b)[a-z]+/,
    say: "“多做”的 more 不放在动词前面，要放在动词后面或名词前面。",
  },
  {
    test: new RegExp(`\\bmore (${SHORT})\\b`),
    say: ([, word]) =>
      `${word} 很短，比较级直接加 er（y 结尾变成 ier），不用 more。`,
  },
  {
    test: new RegExp(`\\b(${SHORT}|expensive|important) than\\b`),
    say: ([, word]) => `有 than 就要用比较级，${word} 要变一变。`,
  },
  {
    test: new RegExp(`\\b(?:${Object.keys(NOT_ER).join("|")})\\b`),
    say: ([word]) => `没有 ${word} 这种说法，要说 ${NOT_ER[word]}。`,
  },
  {
    test: /\b(?!better|worse|more|less|\w+er )(\w+) and \1\b/,
    say: "“越来越”要用比较级重复，比如 hotter and hotter。",
  },
  {
    test: /\bvery (\w+er|better|worse)\b(?<!very)/,
    say: "比较级前面不用 very，用 much。",
  },
  {
    test: /\b(older|taller|younger|bigger) (?:\w+ )(?:years?|centimeters?) than\b/,
    say: ([, word]) => `差多少放在比较级前面：three years ${word} than。`,
  },
  {
    test: new RegExp(`\\b(?:${WHO}) use to\\b`),
    say: "说以前的习惯是 used to，要有 d。",
  },
  {
    test: /(?<!\b(?:am|is|are|was|were|get|got|be) |'m |'s |'re )\bused to (\w+ing)\b/,
    say: "“以前常常”的 used to 后面用动词原形。",
  },
  {
    test: new RegExp(`(?:\\b(?:am|is|are)|'m|'s|'re) used to (?:${VERBS})\\b`),
    when: /\bused to\b/,
    say: "am used to 是“习惯了”。说以前的事，used to 前面没有 am。",
  },
  {
    test: /\b(?:don't|doesn't|didn't|can't|couldn't|won't|haven't|not)\b.*\b(?:nothing|nobody|nowhere|no one)\b/,
    say: "前面已经否定了，后面用 anything、anybody，不用 nothing、nobody。",
  },
  {
    test: /\bdon't think\b.*(?:\b(?:won't|isn't|aren't|doesn't|don't|can't|not)\b)/,
    say: "don't think 已经否定了，后面用肯定的说法，不然意思就反了。",
  },
  {
    test: /\b(?:very|too) (\w+) that\b/,
    say: ([, word]) => `和 that 配合说明结果，用 so ${word} that。`,
  },
  {
    test: new RegExp(
      `\\b(want|wants|wanted|forget|forgot|would like|'d like|need|needs|decided|hope) (?:not )?(${VERBS})\\b`,
    ),
    say: ([, first, second]) =>
      `两个动词之间要有 to：${first.replace(/^'d/, "would")} to ${second}。`,
  },
  {
    test: /\b(?:forget|forgot)\s\w+ing\b/,
    when: /\b(?:forget|forgot) (?:to|my|his|her|the)\b/,
    say: "forget doing 是做过了却不记得。忘了去做，用 forget to do。",
  },
  {
    test: /(?:\b(?:am|is|are)|'m|'re) (like|love|want|know|need|have|go|live|work|think|agree)\b/,
    say: ([, verb]) => `${verb} 是动词，前面不用 be。`,
  },
  {
    test: new RegExp(
      `(?:^|\\b(?:when|because|and|but|if|although|though) )(?:${WHO}) (?!bring|sing|ring|\\w*thing\\b)(\\w+ing)\\b`,
    ),
    say: ([, verb]) =>
      `${verb} 前面少了 be：说现在用 am / is / are，说过去用 was / were。`,
  },
  {
    test: new RegExp(
      `\\b(can|could|should|will|would|must) (?:(?:${WHO}) )?(?!bring|sing|ring|\\w*thing\\b)\\w+ing\\b`,
    ),
    say: ([, modal]) => `${modal} 后面用动词原形，不加 ing。`,
  },
  {
    test: /\b(?:until|till)\b/,
    some: /\b(?:by|before)\b/,
    say: "until 是一直做到那时。最晚那时完成，用 by 或 before。",
  },
  {
    test: /\b(sent|send|sends|gave|give|gives|given|showed|told) (?:the|my|a|an|some|this|that|his|her) \w+ (me|him|her|us|them|you)\b/,
    say: ([, verb, who]) =>
      `${verb} 后面先放人，再放东西。先说东西的话，人前面要加 to：to ${who}。`,
  },
  {
    test: /^have (?:a|an|any|some)\b/,
    when: /^(?:do|can|is|are|could)\b/,
    say: "问有没有，要说出问的是谁：Do you have …?",
  },
  {
    test: /\ba (\w+er)$/,
    when: /\bone\b/,
    say: ([, word]) => `${word} 后面要有名词，不想重复就说 one。`,
  },
  {
    test: /\b(seed|goed|buyed|eated|comed|taked|gived|getted|catched|runned|writed|maked|speaked|teached|thinked|forgetted|sleeped|drinked|bringed)\b/,
    say: ([, word]) => `没有 ${word} 这个过去式，这个动词的过去式不规则。`,
  },
  {
    test: /^(?:the |these |those |my )?(?!this\b|his\b|news\b|bus\b|class\b|glass\b|always\b|yes\b|its\b|sales\b)(\w+s) (is|was)\b/,
    say: ([, noun, be]) =>
      `${noun} 是复数，用 ${be === "is" ? "are" : "were"}，不用 ${be}。`,
  },
  {
    test: /^(?:the|this|that|my|your) (?!people\b|children\b|police\b|teeth\b|feet\b|men\b|women\b)(\w+(?<!s)) (have|need|work|go|take|make)\b/,
    say: ([, noun, verb]) =>
      `${noun} 是单数，动词要用第三人称单数：${{ have: "has", go: "goes" }[verb] ?? `${verb}s`}。`,
  },
  {
    test: /\b(makes?|made|sent|sends?|known|given) (i|he|she|they|we)\b/,
    say: ([, verb, who]) =>
      `${verb} 后面用宾格：${{ i: "me", he: "him", she: "her", they: "them", we: "us" }[who]}。`,
  },
  {
    test: /\bfor i\b/,
    say: "for 后面用宾格 me。",
  },
  {
    test: /\b(am|is|are|was|were|been) (sing|talk|learn|eat|take|watch|speak|work|get|go|come|wait|study|cook|write|read|sleep)\b/,
    say: ([, be, verb]) => `${be} 后面的 ${verb} 要加 ing。`,
  },
  {
    test: /\b(?:had|hadn't) (bring|go|know|come|went|knew|came|take|took)\b/,
    say: ([, verb]) => `had 后面要用过去分词，不用 ${verb}。`,
  },
  {
    test: /\blet's (?!bring\b|sing\b)\w+ing\b/,
    say: "let's 后面用动词原形，不加 ing。",
  },
  {
    test: /\blet's (?:together|all together) \w+/,
    say: "together 放在动词后面：Let's … together。",
  },
  {
    test: /\bremember to\b/,
    when: /\bremember \w+ing\b/,
    say: "remember to do 是记得去做，还没做。记得做过了，用 remember doing。",
  },
  {
    test: /\bremember (?:closed|went|turned|been|met|saw|go|close|turn)\b/,
    say: "remember 后面的动词：做过了用 ing，还没做用 to 加原形。",
  },
  {
    test: /\b(?:make|makes|made) (?:me|him|her|them|us) to\b/,
    say: "make 后面的动词不加 to。",
  },
  {
    test: /\balthough (?:is|was|are|were|rained)\b/,
    say: "although 后面是一句完整的话，要有主语：although it …",
  },
  {
    test: new RegExp(
      `^(?:${WHO}|this \\w+|these \\w+) (?:why|when|where|how|what)\\b`,
    ),
    say: "疑问词要放在句首。",
    question: true,
  },
  {
    test: /^(?!how|what|which|where|why|when|who|excuse|can|could|do|does|did|is|are).*\b(?:how much|what|which \w+|why|where)$/,
    say: "疑问词要放在句首。",
    question: true,
  },
  {
    test: /^how long (?:need|needs)\b/,
    say: "花多长时间用 How long does it take to …?",
  },
  {
    test: /(?<!\ba )\b(two|three|four|five|ten|twenty|\d\d+) (time|day|week|month|year|hour|minute|chair)\b/,
    say: ([, count, noun]) => `${count} 后面的名词用复数：${noun}s。`,
  },
  {
    test: new RegExp(
      `\\b(?:more|too) ((?:${SHORT})(?:er|ter|r)|hotter|bigger)\\b`,
    ),
    say: ([, word]) => `${word} 已经是比较级，前面不用 more 或 too。`,
  },
  {
    test: /\b\w+er then\b/,
    say: "比较用 than，不是 then。",
  },
  {
    test: /\bsince a long time\b/,
    say: "a long time 是一段时间，前面用 for。",
  },
  {
    test: /\bused to (?:is|am|are|was)\b/,
    say: "used to 后面用动词原形 be。",
  },
  {
    test: /(?:\b(?:am|is|are|was|were)|'m|'s|'re) used to be\b/,
    when: /\bused to\b/,
    say: "说以前怎么样，直接说 used to be，前面没有 is / was。",
  },
  {
    test: new RegExp(
      `\\b(?:${WHO}) no (?:think|like|know|move|want|feel|have)\\b`,
    ),
    say: "动词的否定用 don't / doesn't，不用 no。",
  },
  {
    test: /\bnot (?:is|are|am)\b/,
    say: "not 放在 be 后面：is not。",
  },
  {
    test: /\b(?:was|were|is|been) (broke|wrote|took|gave|saw|spoke|ate)\b/,
    say: ([, verb]) => `被动句用过去分词，不用 ${verb}。`,
  },
  {
    test: /^please to\b/,
    say: "please 后面直接用动词原形，不加 to。",
  },
  {
    test: /(?:\b(?:am|is|are)|'m|'s) a (fever|cold|headache|toothache)\b/,
    say: ([, noun]) => `身体不舒服用 have：have a ${noun}。`,
  },
  {
    test: /^(?!.*\bthan\b).*\b(am|is|are)\b.*\byesterday$/,
    say: ([, be]) => `有 yesterday，be 要用过去式，不用 ${be}。`,
  },
  {
    test: /\b(he|she|it) don't\b/,
    say: ([, who]) => `主语是 ${who}，用 doesn't。`,
  },
  {
    test: /\bdoes (?:i|you|we|they)\b/,
    say: "主语是 I、you、we、they，用 do。",
  },
  {
    test: /\blisten (?!to\b)(?:your|my|the|it|him|her|me)\b/,
    say: "listen 后面要加 to。没听清某个词，用 catch 或 hear。",
  },
];

const BE = new Set("am is are was were be been being".split(" "));
const ARTICLES = new Set(["a", "an"]);
const SMALL = new Set([
  ..."am is are was were be been do does did have has had to a an the for of at in on that if it".split(
    " ",
  ),
]);
type Step = { put?: string; gone?: string; next: string; before: string };
/** The fewest words that have to change, or null when more than two of them. */
function steps(typed: string[], right: string[]): Step[] | null {
  const table = Array.from({ length: typed.length + 1 }, (_, i) =>
    Array.from({ length: right.length + 1 }, (_, j) => (i && j ? 0 : i + j)),
  );
  for (let i = 1; i <= typed.length; i += 1)
    for (let j = 1; j <= right.length; j += 1)
      table[i][j] =
        typed[i - 1] === right[j - 1]
          ? table[i - 1][j - 1]
          : 1 + Math.min(table[i - 1][j - 1], table[i - 1][j], table[i][j - 1]);
  if (table[typed.length][right.length] > 2) return null;
  const found: Step[] = [];
  let [i, j] = [typed.length, right.length];
  while (i || j) {
    const next = right[j] ?? "";
    const before = typed[i - 2] ?? "";
    if (i && j && typed[i - 1] === right[j - 1]) {
      i -= 1;
      j -= 1;
    } else if (i && j && table[i][j] === table[i - 1][j - 1] + 1) {
      found.unshift({ gone: typed[i - 1], put: right[j - 1], next, before });
      i -= 1;
      j -= 1;
    } else if (j && table[i][j] === table[i][j - 1] + 1) {
      found.unshift({ put: right[j - 1], next, before: typed[i - 1] ?? "" });
      j -= 1;
    } else {
      found.unshift({ gone: typed[i - 1], next, before });
      i -= 1;
    }
  }
  return found;
}
const PRESENT = new Set(["am", "is", "are"]);
const PAST = new Set(["was", "were"]);
/** "sang" beside "sings": both can be right where the Chinese does not say when. */
const past = (word: string) =>
  !/(?:s|ing|er|est)$/.test(word) &&
  basesOf(word).some((base) => base !== word);
const plainForm = (word: string) => !past(word) && !/(?:s|ing)$/.test(word);
/** Words that are adjectives as well, so "has to be clean" is as good as "be cleaned". */
const ALSO_ADJECTIVE = new Set(["clean", "open", "free", "close", "late"]);
/** A wrong form, never a choice: "she have", "didn't saw", "to drinking". */
function wrongForm(gone: string, put: string, before: string): boolean {
  // "If I were" is as good as "if I was".
  if (gone === "were" && put === "was")
    return before !== "i" && before !== "he";
  if (BE.has(gone) || BE.has(put))
    return [PRESENT, PAST].some((set) => set.has(gone) && set.has(put));
  if (/^(?:have|has)$/.test(gone) && /^(?:have|has)$/.test(put)) return true;
  const person = /^(?:|e)s$/.test(
    put.startsWith(gone)
      ? put.slice(gone.length)
      : gone.startsWith(put)
        ? gone.slice(put.length)
        : "",
  );
  if (new RegExp(`^(?:${WHO})$`).test(before)) return person;
  if (
    /^(?:did|didn't|do|don't|does|doesn't|can|can't|could|should|will|won't|to)$/.test(
      before,
    )
  )
    return plainForm(put) && !plainForm(gone);
  if (/^(?:have|has|haven't|hasn't)$/.test(before))
    return past(put) && plainForm(gone);
  if (/^(?:is|are|was|were|be|been)$/.test(before))
    return past(put) && plainForm(gone) && !ALSO_ADJECTIVE.has(gone);
  return false;
}
/** British English has "toothache" without an article. */
const BARE = /^(?:toothache|stomachache|backache|earache)$/;
/** At home with or without "the", on either side of the ocean. */
const PLACES = /^(?:hospital|school|work|bed|lunch|dinner|breakfast)$/;
/** These also happen by themselves: "the meeting moved to three". */
const BY_ITSELF =
  /^(?:moved|changed|finished|started|closed|opened|ended|broke|broken|sold|shipped|getting)$/;
/**
 * Names the small difference to the nearest right answer. `sure` only for what no speaker would
 * say: another tense, an extra auxiliary or a word left out can be a choice.
 */
function near(
  typed: string,
  known: string[],
): { sure: boolean; message: string } | null {
  const words = (text: string) => text.split(" ");
  const found = known
    .map((line) => steps(words(typed), words(line)))
    .filter((list): list is Step[] => Boolean(list?.length))
    .sort((a, b) => a.length - b.length);
  const sure: string[] = [];
  const seen: string[] = [];
  // All the nearest answers count: what one of them allows is not wrong.
  const close = found.filter((list) => list.length === found[0].length);
  for (const list of close) {
    const wrong: string[] = [];
    const notes: string[] = [];
    let small = true;
    for (const { put, gone, next, before } of list) {
      if (put && gone) {
        if (!sameLexeme(put, gone) && !(BE.has(put) && BE.has(gone))) {
          small = ARTICLES.has(put) && gone === "the";
          if (!small) break;
        }
        notes.push(`你写的是 ${gone}，参考是 ${put}`);
        if (wrongForm(gone, put, before)) wrong.push(`${gone} 要写成 ${put}`);
      } else if (put) {
        if (!SMALL.has(put)) {
          small = false;
          break;
        }
        notes.push(next ? `参考在 ${next} 前面有 ${put}` : `参考最后有 ${put}`);
        if (
          (ARTICLES.has(put) &&
            !(before === "with" && next === "card") &&
            !BARE.test(next) &&
            !/s$/.test(next) &&
            list.length === 1) ||
          (put === "the" &&
            !(before === "" && /s$/.test(next)) &&
            !PLACES.test(next) &&
            list.length === 1) ||
          (put === "to" && !/^(?:help|me|him|her|us|them)$/.test(before)) ||
          (BE.has(put) &&
            !BY_ITSELF.test(next) &&
            (list.length === 1 || put === "be"))
        )
          wrong.push(`${next || "句尾"} 前面少了 ${put}`);
      } else if (gone) {
        if (!SMALL.has(gone)) {
          small = false;
          break;
        }
        notes.push(`参考里没有 ${gone}`);
      }
    }
    if (!small) continue;
    const bare =
      list.length === 1 && list[0].gone && list[0].put === `${list[0].gone}s`;
    if (!wrong.length && !(bare && close.length > 1))
      return { sure: false, message: tell(notes) };
    if (!sure.length) {
      sure.push(...wrong);
      seen.push(...notes);
    }
  }
  return sure.length
    ? { sure: true, message: `差一点就对了：${sure.join("，")}。` }
    : null;
}
const tell = (notes: string[]) => `和参考只差一点：${notes.join("，")}。`;

/** The very sentence with yes and no turned round. Anything else may be another way to say it. */
export function turnedRound(text: string, known: string[]): boolean {
  const denies = (line: string) => /\b(?:not|never|no)\b|n't\b/.test(line);
  const bones = (line: string) =>
    line
      .replace(/\b(?:do|does|did)(?:n't)?\b|\b(?:not|never|no)\b/g, " ")
      .replace(/n't\b/g, " ")
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => basesOf(word).sort().at(0))
      .join(" ");
  const typed = plain(text);
  return known
    .map(plain)
    .some(
      (line) => denies(line) !== denies(typed) && bones(line) === bones(typed),
    );
}

/** Exactly one of the right answers, small words and all. */
export const isKnown = (text: string, known: string[]) =>
  known.some((line) => plain(line) === plain(text));
/** A rule of the lesson that the answer breaks. */
export function brokenRule(
  text: string,
  known: string[],
  question = true,
): string | null {
  // Somebody's own words inside the sentence follow their own order.
  if (/["“”]/.test(text)) return null;
  const typed = plain(text);
  const right = known.map(plain);
  for (const rule of RULES) {
    const found = rule.test.exec(typed);
    if (!found || right.some((line) => rule.test.test(line))) continue;
    if (rule.question && !question) continue;
    if (rule.when && !right.every((line) => rule.when!.test(line))) continue;
    if (rule.some && !right.some((line) => rule.some!.test(line))) continue;
    return typeof rule.say === "string" ? rule.say : rule.say(found);
  }
  return null;
}
export const smallDifference = (text: string, known: string[]) =>
  near(plain(text), known.map(plain));
