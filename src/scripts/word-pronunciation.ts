export interface WordGuide {
  readonly lemma: string;
  readonly accent: "US";
  readonly meaning: string;
  readonly ipa: string;
  /** Capitalization marks stress; this is a spelling cue, not a phonetic alphabet. */
  readonly stress: string;
  readonly tip: string;
  readonly sourceUrl: string;
  readonly formNote?: string;
}

const dictionary = "https://dictionary.cambridge.org/";
const normalize = (word: string) =>
  word.normalize("NFKC").trim().toLowerCase().replace(/[’‘]/g, "'");

// US IPA references checked against each linked Cambridge pronunciation entry on
// 2026-11-11. Meanings, stress cues and teaching tips are authored for this app.
// A cue such as TECH-ni-cal highlights spelling; the IPA/audio supply the sounds.
const entries: Readonly<
  Record<string, readonly [string, string, string, string]>
> = {
  technical: [
    "技术的",
    "/ˈtek.nɪ.kəl/",
    "TECH-ni-cal",
    "第一音节最突出；ch 在这个词里读 /k/，不是 /tʃ/。",
  ],
  account: [
    "账户；客户业务",
    "/əˈkaʊnt/",
    "ac-COUNT",
    "重音在后半段；开头轻读 /ə/，结尾保留 /nt/。",
  ],
  manager: [
    "经理；管理者",
    "/ˈmæn.ə.dʒɚ/",
    "MAN-a-ger",
    "重音在第一音节；中间轻读，g 在这里读 /dʒ/。",
  ],
  opportunity: [
    "机会",
    "/ˌɑː.pɚˈtuː.nə.t̬i/",
    "op-por-TU-ni-ty",
    "主要重音落在 TU；不要把每个音节都读得一样重。",
  ],
  customer: [
    "客户；顾客",
    "/ˈkʌs.tə.mɚ/",
    "CUS-to-mer",
    "重音在第一音节；后面两个音节读轻一些。",
  ],
  internal: [
    "内部的",
    "/ɪnˈtɝː.nəl/",
    "in-TER-nal",
    "重音在 TER；美式重读元音带 /r/ 音。",
  ],
  experience: [
    "经验；经历",
    "/ɪkˈspɪr.i.əns/",
    "ex-PE-ri-ence",
    "重音在 PE；开头轻读，注意结尾 /ns/，不要多加一个元音。",
  ],
  valuable: [
    "有价值的",
    "/ˈvæl.jə.bəl/",
    "VAL-u-a-ble",
    "重音在开头；字母组合 ua 常连成轻读部分，不必逐字母分开。",
  ],
  contribute: [
    "贡献；作出贡献",
    "/kənˈtrɪb.juːt/",
    "con-TRIB-ute",
    "这里采用美式参考：重音在 TRIB，结尾保留 /t/。",
  ],
  colleague: [
    "同事",
    "/ˈkɑː.liːɡ/",
    "COL-league",
    "重音在第一音节；league 的元音 /iː/ 较长，词尾是 /ɡ/。",
  ],
  challenge: [
    "挑战",
    "/ˈtʃæl.ɪndʒ/",
    "CHAL-lenge",
    "重音在开头；开头 /tʃ/ 和结尾 /dʒ/ 不同，注意回听区别。",
  ],
  familiar: [
    "熟悉的",
    "/fəˈmɪl.i.jɚ/",
    "fa-MIL-iar",
    "重音在 MIL；开头轻读 /fə/，后面的元音连贯一些。",
  ],
  background: [
    "背景；经历",
    "/ˈbæk.ɡraʊnd/",
    "BACK-ground",
    "重音在 BACK；ground 中 /aʊ/ 有滑动，结尾保留 /nd/。",
  ],
  excited: [
    "兴奋的；期待的",
    "/ɪkˈsaɪ.t̬ɪd/",
    "ex-CI-ted",
    "重音在 CI；-ed 在这里会增加一个音节，不要省掉。",
  ],
  comfortable: [
    "舒适的；自在的",
    "/ˈkʌm.fɚ.t̬ə.bəl/",
    "COM-fort-a-ble",
    "重音在开头；后面轻读，常见连读会比按拼写逐段读更紧凑。",
  ],
};

// These four regular plural references are derived from the checked base IPA.
// /z/ follows the voiced endings here; challenge adds /ɪz/ after /dʒ/.
// /z/ and /ɪz/ teaching reference (UNAM):
// https://portalacademico.cch.unam.mx/ingles1/describing-house-belongings/pronunciation
// Plural spelling and /ɪz/ reference:
// https://dictionary.cambridge.org/grammar/british-grammar/plurals
// Explicit form notes keep the source entry (singular) distinct from this form.
const plurals: Readonly<
  Record<string, readonly [string, string, string, string]>
> = {
  customers: [
    "customer",
    "/ˈkʌs.tə.mɚz/",
    "CUS-to-mers",
    "复数形式：词尾加 /z/；来源链接展示原词 customer。",
  ],
  colleagues: [
    "colleague",
    "/ˈkɑː.liːɡz/",
    "COL-leagues",
    "复数形式：/ɡ/ 后还有 /z/；来源链接展示原词 colleague。",
  ],
  challenges: [
    "challenge",
    "/ˈtʃæl.ɪn.dʒɪz/",
    "CHAL-len-ges",
    "复数形式：末尾增加 /ɪz/ 音节；来源链接展示原词 challenge。",
  ],
  backgrounds: [
    "background",
    "/ˈbæk.ɡraʊndz/",
    "BACK-grounds",
    "复数形式：结尾 /nd/ 后还有 /z/；来源链接展示原词 background。",
  ],
};

export function getWordGuide(word: string): WordGuide | null {
  const lookup = normalize(word);
  const plural = Object.hasOwn(plurals, lookup) ? plurals[lookup] : null;
  const lemma = plural?.[0] ?? lookup;
  if (!Object.hasOwn(entries, lemma)) return null;
  const [meaning, ipa, stress, tip] = entries[lemma];
  return {
    lemma,
    accent: "US",
    meaning,
    ipa: plural?.[1] ?? ipa,
    stress: plural?.[2] ?? stress,
    tip,
    sourceUrl: `${dictionary}pronunciation/english/${lemma}`,
    ...(plural ? { formNote: plural[3] } : {}),
  };
}

/** Only a selected lexical token is linked; never a sentence or private context. */
export function wordDictionaryUrl(word: string): string {
  const lookup = normalize(word);
  if (
    lookup.length > 100 ||
    !/^[\p{Script=Latin}\p{M}0-9]+(?:'[\p{Script=Latin}\p{M}0-9]+)*$/u.test(
      lookup,
    )
  )
    return dictionary;
  const encoded = encodeURIComponent(lookup).replace(/'/g, "%27");
  return `${dictionary}dictionary/english/${encoded}`;
}
