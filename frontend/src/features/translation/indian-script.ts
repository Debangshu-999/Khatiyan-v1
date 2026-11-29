/**
 * Which Indian script a text is written in (2026-11-25). Read from the letters,
 * not guessed: Devanagari is taken as Hindi, so Marathi translates as Hindi, and
 * romanised text ("ami bhalo achi") is plain English letters and not detected.
 */

export type IndianScript =
  | "arabic"
  | "bengali"
  | "devanagari"
  | "gujarati"
  | "gurmukhi"
  | "kannada"
  | "malayalam"
  | "odia"
  | "tamil"
  | "telugu";

/** The languages ML Kit translates on the phone. Malayalam, Punjabi and Odia have no model. */
export type TranslateLanguage = "bn" | "gu" | "hi" | "kn" | "ta" | "te" | "ur";

const BLOCKS: { from: number; script: IndianScript; to: number }[] = [
  { from: 0x0600, script: "arabic", to: 0x06ff },
  { from: 0x0900, script: "devanagari", to: 0x097f },
  { from: 0x0980, script: "bengali", to: 0x09ff },
  { from: 0x0a00, script: "gurmukhi", to: 0x0a7f },
  { from: 0x0a80, script: "gujarati", to: 0x0aff },
  { from: 0x0b00, script: "odia", to: 0x0b7f },
  { from: 0x0b80, script: "tamil", to: 0x0bff },
  { from: 0x0c00, script: "telugu", to: 0x0c7f },
  { from: 0x0c80, script: "kannada", to: 0x0cff },
  { from: 0x0d00, script: "malayalam", to: 0x0d7f },
];

const LANGUAGE: Partial<Record<IndianScript, TranslateLanguage>> = {
  arabic: "ur",
  bengali: "bn",
  devanagari: "hi",
  gujarati: "gu",
  kannada: "kn",
  tamil: "ta",
  telugu: "te",
};

const NAMES: Record<TranslateLanguage, string> = {
  bn: "Bengali",
  gu: "Gujarati",
  hi: "Hindi",
  kn: "Kannada",
  ta: "Tamil",
  te: "Telugu",
  ur: "Urdu",
};

/** The Indian script with the most characters in the text, or null when there is none. */
export function detectIndianScript(text: string | null | undefined): IndianScript | null {
  if (!text) return null;
  const counts = new Map<IndianScript, number>();
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const block = BLOCKS.find((item) => code >= item.from && code <= item.to);
    if (block) counts.set(block.script, (counts.get(block.script) ?? 0) + 1);
  }
  let best: IndianScript | null = null;
  let bestCount = 0;
  for (const [script, count] of counts) {
    if (count > bestCount) {
      best = script;
      bestCount = count;
    }
  }
  return best;
}

/** The language to translate the text from, or null when it has no translatable Indian script. */
export function translateLanguageOf(text: string | null | undefined): TranslateLanguage | null {
  const script = detectIndianScript(text);
  return script ? LANGUAGE[script] ?? null : null;
}

/** "Bengali", for "Downloading Bengali, one time…". */
export function languageName(language: TranslateLanguage): string {
  return NAMES[language];
}

/**
 * A line height with room for tall letters (2026-11-25): Hindi's headline and
 * Tamil's tall vowel signs are cut off by a line height set for English.
 */
export function roomForIndianScript(text: string | null | undefined, lineHeight: number): number {
  return detectIndianScript(text) ? Math.round(lineHeight * 1.3) : lineHeight;
}
