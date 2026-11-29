/**
 * People's names are English only (user, 2026-11-25): A–Z, a–z, spaces, `.`,
 * `'` and `-`, starting with a letter. The server's `@EnglishName` is the same
 * rule. Property names, descriptions, nearby places and chat stay free text in
 * any script.
 */
const ENGLISH_NAME = /^[A-Za-z][A-Za-z .'-]*$/;

/**
 * What a name field keeps as someone types or pastes (user, 2026-11-25): only
 * English letters, spaces, `.`, `'` and `-`. A Bengali or Hindi keyboard types
 * nothing, and a pasted "আশা Roy" keeps " Roy".
 */
export function keepEnglishNameLetters(value: string): string {
  return value.replace(/[^A-Za-z .'-]/g, "");
}

/** The problem with a typed name, or null. Blank is null: the form's required check owns that. */
export function englishNameError(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return ENGLISH_NAME.test(trimmed) ? null : "Use English letters for names";
}
