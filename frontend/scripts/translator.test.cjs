const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

/** On-phone translation to English through ML Kit (2026-11-25). */
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, "..", "src/features/translation/translator.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;

/** A fresh copy of translator.ts, with the native module (or its absence) and the platform faked. */
function load({ native, os = "android" }) {
  const exports = {};
  const fakeRequire = (name) => {
    if (name === "react-native") return { Platform: { OS: os } };
    if (name === "@bsky.app/expo-translate-text") {
      if (!native) throw new Error("Cannot find native module 'ExpoTranslateText'");
      return native;
    }
    throw new Error(`unexpected require ${name}`);
  };
  new Function("exports", "require", source)(exports, fakeRequire);
  return exports;
}

test("no native module (Expo Go): not available, and nothing throws on load", () => {
  const translator = load({ native: null });
  assert.equal(translator.translationAvailable(), false);
});

test("web never offers translation", () => {
  const translator = load({ native: { onTranslateTask: async () => ({ translatedTexts: [] }) }, os: "web" });
  assert.equal(translator.translationAvailable(), false);
});

test("translates in input order, to English, and caches each text", async () => {
  const calls = [];
  const translator = load({
    native: {
      onTranslateTask: async (request) => {
        calls.push(request);
        // Keyed by index, answered in a shuffled order, as the Android module may.
        const keys = Object.keys(request.input).reverse();
        return { sourceLanguage: "bn", targetLanguage: "en", translatedTexts: Object.fromEntries(keys.map((key) => [key, `EN(${request.input[key]})`])) };
      },
    },
  });
  assert.equal(translator.translationAvailable(), true);
  assert.deepEqual(await translator.translateToEnglish(["আমি", "ভালো"], "bn"), ["EN(আমি)", "EN(ভালো)"]);
  assert.deepEqual(calls[0], { input: { 0: "আমি", 1: "ভালো" }, sourceLangCode: "bn", targetLangCode: "en" });
  // The second time only the new text reaches ML Kit.
  assert.deepEqual(await translator.translateToEnglish(["ভালো", "আছি"], "bn"), ["EN(ভালো)", "EN(আছি)"]);
  assert.deepEqual(calls[1].input, { 0: "আছি" });
});

test("a failed first download rejects, so the caller can say so", async () => {
  const translator = load({ native: { onTranslateTask: async () => { throw new Error("MODEL_DOWNLOAD_FAILED"); } } });
  await assert.rejects(translator.translateToEnglish(["আমি"], "bn"), /MODEL_DOWNLOAD_FAILED/);
});

test("a translation that never answers (offline first download) gives up", async () => {
  const translator = load({ native: { onTranslateTask: () => new Promise(() => {}) } });
  await assert.rejects(translator.translateToEnglish(["আমি"], "bn", 30), /timed out/);
});
