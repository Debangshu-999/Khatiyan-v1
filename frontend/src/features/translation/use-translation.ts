import { useMemo, useRef, useState } from "react";

import { useToast } from "@/components/toast";
import { languageName, translateLanguageOf, type TranslateLanguage } from "@/features/translation/indian-script";
import { translateToEnglish, translationAvailable } from "@/features/translation/translator";

export type Translation = {
  /** The build can translate and at least one text is in a supported Indian script. */
  canTranslate: boolean;
  /** "Translating…", then "Downloading Bengali, one time…" after 2 s, while working. */
  busyLabel: string | null;
  /** English is showing. */
  translated: boolean;
  /** Translate, or go back to the original. */
  toggle: () => void;
  /** The English for a text when translated, else the text as written. */
  shown: (text: string) => string;
};

/**
 * Translate a set of texts to English and back (user, 2026-11-25): one chat
 * message, or every text in a property profile or nearby-place view. Texts are
 * grouped by language and each group goes to ML Kit in one call.
 */
export function useTranslation(texts: (string | null | undefined)[]): Translation {
  const toast = useToast();
  const [translations, setTranslations] = useState<Map<string, string> | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const working = useRef(false);

  const signature = texts.join("\u0001");
  const groups = useMemo(() => {
    const byLanguage = new Map<TranslateLanguage, string[]>();
    for (const text of texts) {
      const language = translateLanguageOf(text);
      if (text && language) byLanguage.set(language, [...(byLanguage.get(language) ?? []), text]);
    }
    return byLanguage;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const canTranslate = groups.size > 0 && translationAvailable();

  const toggle = () => {
    if (translations) {
      setTranslations(null);
      return;
    }
    if (working.current || !canTranslate) return;
    working.current = true;
    const first = groups.keys().next().value as TranslateLanguage;
    setBusyLabel("Translating…");
    // A first translation in a language downloads its model, so a long wait says so.
    const slow = setTimeout(() => setBusyLabel(`Downloading ${languageName(first)}, one time…`), 2000);
    void (async () => {
      try {
        const english = new Map<string, string>();
        for (const [language, list] of groups) {
          const out = await translateToEnglish(list, language);
          list.forEach((text, index) => english.set(text, out[index] ?? text));
        }
        setTranslations(english);
      } catch {
        toast.error("Could not translate. Try again.");
      } finally {
        clearTimeout(slow);
        setBusyLabel(null);
        working.current = false;
      }
    })();
  };

  return {
    busyLabel,
    canTranslate,
    shown: (text: string) => translations?.get(text) ?? text,
    toggle,
    translated: translations !== null,
  };
}
