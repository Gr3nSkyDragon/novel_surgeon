/** What the symbols menu puts on the page. */
export type SymbolSet = { label: string; items: string[] };

export const SYMBOL_TABS: { id: "symbols" | "letters" | "faces"; label: string; sets: SymbolSet[] }[] = [
  {
    id: "symbols",
    label: "Symbols",
    sets: [
      { label: "Punctuation", items: [..."—–…“”‘’«»‹›¡¿•·‽"] },
      { label: "Marks", items: [..."§¶†‡©®™°№′″¦"] },
      { label: "Money", items: [..."$¢£€¥₩₹₿"] },
      { label: "Math", items: [..."×÷±≠≈≤≥∞√½⅓¼¾²³π"] },
      { label: "Arrows", items: [..."←→↑↓↔⇐⇒⇑⇓↻"] },
      { label: "Shapes", items: [..."★☆♥♡♦♣♠♪♫☾☀✓✗■□▲△●○◆"] },
    ],
  },
  {
    id: "letters",
    label: "Letters",
    sets: [
      { label: "Lowercase", items: [..."áàâäãåāæçéèêëēíìîïīñóòôöõøōœßúùûüūýÿðþ"] },
      { label: "Uppercase", items: [..."ÁÀÂÄÃÅĀÆÇÉÈÊËĒÍÌÎÏĪÑÓÒÔÖÕØŌŒÚÙÛÜŪÝŸÐÞ"] },
      { label: "Greek", items: [..."αβγδεζηθλμξπρστφχψωΓΔΘΛΞΠΣΦΨΩ"] },
    ],
  },
  {
    id: "faces",
    label: "Faces",
    sets: [
      { label: "Typed", items: [":)", ":(", ";)", ":D", ":P", ":O", ":/", ":|", ":3", ":'(", ">:(", "XD", "<3", "</3", "B)", "\\o/"] },
      { label: "Upright", items: ["^_^", "-_-", "o_O", "T_T", ">_<", "¬_¬", "u_u", "*_*", "(^_^)/", "m(_ _)m", "orz"] },
      { label: "Bigger", items: ["¯\\_(ツ)_/¯", "(ಠ_ಠ)", "ʕ•ᴥ•ʔ", "(ᵔᴥᵔ)", "(•_•)", "( ͡° ͜ʖ ͡°)", "(づ｡◕‿‿◕｡)づ", "(ノಠ益ಠ)ノ", "(╯°□°)╯︵ ┻━┻", "┬─┬ ノ( ゜-゜ノ)", "(ง •̀_•́)ง", "♪┏(・o･)┛♪"] },
    ],
  },
];

export const RECENT_SYMBOLS = 12;
/** The newest first, each once. */
export const usedSymbol = (recent: string[], symbol: string): string[] => [symbol, ...recent.filter((item) => item !== symbol)].slice(0, RECENT_SYMBOLS);
