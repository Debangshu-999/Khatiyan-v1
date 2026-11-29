import { Platform } from "react-native";

import type { TranslateLanguage } from "@/features/translation/indian-script";

/**
 * Translation to English on the phone, through Google ML Kit (user, 2026-11-25).
 * Free, offline once a language's model is downloaded (about 30 MB, once), and the
 * text never leaves the phone.
 *
 * <p>The module is native: Expo Go and the web preview do not have it, and it
 * throws as soon as it is imported. So it is loaded lazily inside a try, and
 * every Translate control hides when it is missing.
 */

type TranslateModule = typeof import("@bsky.app/expo-translate-text");

let loaded: TranslateModule | null | undefined;

function translateModule(): TranslateModule | null {
  if (loaded !== undefined) return loaded;
  if (Platform.OS === "web") {
    loaded = null;
    return loaded;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = require("@bsky.app/expo-translate-text") as TranslateModule;
  } catch {
    loaded = null;
  }
  return loaded;
}

/** Whether this build can translate at all. */
export function translationAvailable(): boolean {
  return translateModule() !== null;
}

/** Translations already made this session, by language and text. */
const cache = new Map<string, string>();
const cacheKey = (language: TranslateLanguage, text: string) => `${language}\u0000${text}`;

/**
 * The texts in English, in the same order. Texts already translated this session
 * are not sent again. Rejects when ML Kit fails, including a first-time model
 * download that cannot happen offline.
 */
export async function translateToEnglish(
  texts: string[],
  language: TranslateLanguage,
  timeoutMs = TRANSLATE_TIMEOUT_MS,
): Promise<string[]> {
  const module = translateModule();
  if (!module) throw new Error("Translation is not available in this build");
  const missing = [...new Set(texts.filter((text) => !cache.has(cacheKey(language, text))))];
  if (missing.length > 0) {
    // Keyed by index, not a list (final review, 2026-11-25): on Android a list comes
    // back in the order the translations finish, which pairs texts wrongly. An
    // object comes back under the same keys.
    const input = Object.fromEntries(missing.map((text, index) => [String(index), text]));
    const result = await withTimeout(
      module.onTranslateTask({ input, sourceLangCode: language, targetLangCode: "en" }),
      timeoutMs,
    );
    const translated = result.translatedTexts as Record<string, string | string[]> | string | string[];
    missing.forEach((text, index) => {
      const value = typeof translated === "object" && !Array.isArray(translated) ? translated[String(index)] : undefined;
      cache.set(cacheKey(language, text), typeof value === "string" && value ? value : text);
    });
  }
  return texts.map((text) => cache.get(cacheKey(language, text)) ?? text);
}

/**
 * How long a translation may take, first model download included (final review,
 * 2026-11-25). ML Kit waits for a network instead of failing, so offline the
 * first translation would never answer and the control would stay busy.
 */
const TRANSLATE_TIMEOUT_MS = 90_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Translation timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
