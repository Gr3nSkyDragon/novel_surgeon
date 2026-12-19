/** Numbers as people say them. */
const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const BIG = ["", "thousand", "million", "billion", "trillion"];
const ODD_ORDINALS: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };

export function cardinal(value: number): string {
  if (value < 20) return ONES[value];
  if (value < 100) return TENS[Math.floor(value / 10)] + (value % 10 ? `-${ONES[value % 10]}` : "");
  if (value < 1000) return `${ONES[Math.floor(value / 100)]} hundred${value % 100 ? ` and ${cardinal(value % 100)}` : ""}`;
  const parts: string[] = [];
  let left = value;
  for (let step = 0; left > 0 && step < BIG.length; step += 1) {
    const group = left % 1000;
    if (group) parts.unshift(`${cardinal(group)}${BIG[step] && ` ${BIG[step]}`}`);
    left = Math.floor(left / 1000);
  }
  return parts.join(" ");
}

export function ordinal(value: number): string {
  return cardinal(value).replace(/[a-z]+$/, (last) => ODD_ORDINALS[last] ?? (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`));
}

/** 1984 as nineteen eighty-four, 1905 as nineteen oh five, 2006 as two thousand and six. */
export function year(value: number): string {
  const [front, back] = [Math.floor(value / 100), value % 100];
  if (back === 0) return value % 1000 === 0 ? cardinal(value) : `${cardinal(front)} hundred`;
  if (value % 1000 < 10) return `${cardinal(value - back)} and ${ONES[back]}`;
  return `${cardinal(front)} ${back < 10 ? `oh ${ONES[back]}` : cardinal(back)}`;
}

const digits = (text: string) => [...text].map((digit) => ONES[Number(digit)]).join(" ");
const plural = (words: string) => words.replace(/(y|ve|f|s|x|)$/, (end) => ({ y: "ies", s: "ses", x: "xes" })[end] ?? `${end}s`);
const whole = (text: string) => {
  const plain = text.replace(/,/g, "");
  // Long runs of digits, and ones that start with zero, are read out one by one.
  return plain.length > 15 || (plain.length > 1 && plain.startsWith("0")) ? digits(plain) : cardinal(Number(plain));
};
const MONEY: Record<string, [string, string]> = { $: ["dollar", "cent"], "£": ["pound", "penny"], "€": ["euro", "cent"] };

/** Write out every number in a text. */
export function spellNumbers(text: string): string {
  return text
    .replace(/([$£€])(\d[\d,]*)(?:\.(\d\d))?(?: (hundred|thousand|million|billion|trillion))?(?![\d.]*\d)/g, (_, sign: string, main: string, cents?: string, scale?: string) => {
      const [unit, small] = MONEY[sign];
      const amount = Number(main.replace(/,/g, ""));
      const count = (value: number, name: string) => `${cardinal(value)} ${value === 1 ? name : name === "penny" ? "pence" : `${name}s`}`;
      if (scale) return `${cardinal(amount)}${cents ? ` point ${digits(cents)}` : ""} ${scale} ${unit}s`;
      if (!cents || cents === "00") return count(amount, unit);
      return amount ? `${count(amount, unit)} and ${count(Number(cents), small)}` : count(Number(cents), small);
    })
    .replace(/\b(\d{1,2}):(\d\d)\b/g, (_, hour: string, minute: string) => `${cardinal(Number(hour))} ${minute === "00" ? "o'clock" : minute.startsWith("0") ? `oh ${ONES[Number(minute)]}` : cardinal(Number(minute))}`)
    .replace(/\b(\d[\d,]*)(st|nd|rd|th)\b/gi, (_, value: string) => ordinal(Number(value.replace(/,/g, ""))))
    .replace(/(?<![\d,.])(1[1-9]|20)(\d)0['’]?s\b/g, (_, front: string, tens: string) => `${tens === "0" ? `${cardinal(Number(front))} hundreds` : tens === "1" ? `${cardinal(Number(front))} tens` : `${cardinal(Number(front))} ${plural(TENS[Number(tens)])}`}`)
    .replace(/(?<![\d])['’](\d)0s\b/g, (_, tens: string) => plural(Number(tens) > 1 ? TENS[Number(tens)] : "ten"))
    .replace(/(?<![\d,.])(1[1-9]\d\d|20\d\d)(?![\d,]*\d|\.\d)/g, (value) => year(Number(value)))
    .replace(/(\d[\d,]*)\.(\d+)/g, (_, main: string, rest: string) => `${whole(main)} point ${digits(rest)}`)
    .replace(/(?<=\d)\s?%/g, " percent")
    .replace(/(\d) ?[–-] ?(?=\d)/g, "$1 to ")
    .replace(/\d+(?:,\d{3})*/g, whole);
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
/** "Chapter IV" as "Chapter 4". */
export function romanHeadings(text: string): string {
  return text.replace(/\b(chapter|part|book|act|volume|scene)\s+([IVXLC]+)\b/gi, (all, name: string, numeral: string) => {
    if (numeral !== numeral.toUpperCase()) return all;
    const values = [...numeral].map((letter) => ROMAN[letter]);
    return `${name} ${values.reduce((sum, value, at) => sum + (value < (values[at + 1] ?? 0) ? -value : value), 0)}`;
  });
}
