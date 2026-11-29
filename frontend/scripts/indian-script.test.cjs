const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

/** Which Indian script a text is in, and room for its tall letters (2026-11-25). */
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const lib = {};
new Function("exports", ts.transpileModule(read("src/features/translation/indian-script.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText)(lib);

test("each supported script maps to its ML Kit language", () => {
  assert.equal(lib.translateLanguageOf("আমি ভালো আছি"), "bn");
  assert.equal(lib.translateLanguageOf("मैं ठीक हूँ"), "hi");
  assert.equal(lib.translateLanguageOf("நான் நலம்"), "ta");
  assert.equal(lib.translateLanguageOf("నేను బాగున్నాను"), "te");
  assert.equal(lib.translateLanguageOf("હું ઠીક છું"), "gu");
  assert.equal(lib.translateLanguageOf("ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ"), "kn");
  assert.equal(lib.translateLanguageOf("میں ٹھیک ہوں"), "ur");
});

test("unsupported scripts, romanised and English text have no language", () => {
  assert.equal(lib.translateLanguageOf("ഞാൻ സുഖമാണ്"), null);
  assert.equal(lib.translateLanguageOf("ਮੈਂ ਠੀਕ ਹਾਂ"), null);
  assert.equal(lib.translateLanguageOf("ମୁଁ ଭଲ ଅଛି"), null);
  assert.equal(lib.translateLanguageOf("ami bhalo achi"), null);
  assert.equal(lib.translateLanguageOf(""), null);
  assert.equal(lib.detectIndianScript("ഞാൻ"), "malayalam");
});

test("mixed text goes by the script with the most characters", () => {
  assert.equal(lib.translateLanguageOf("WiFi নেই room 101"), "bn");
});

test("language names for the download label", () => {
  assert.equal(lib.languageName("bn"), "Bengali");
  assert.equal(lib.languageName("ur"), "Urdu");
});

test("text in an Indian script gets more line height", () => {
  assert.equal(lib.roomForIndianScript("Hello", 18), 18);
  assert.equal(lib.roomForIndianScript("নমস্কার", 18), 23);
  assert.equal(lib.roomForIndianScript(null, 18), 18);
});

test("the texts that can be in an Indian script get the room", () => {
  for (const file of [
    "src/features/chat/message-bubble.tsx",
    "src/features/discovery/components/property-profile.tsx",
    "src/features/discovery/components/nearby-place-card.tsx",
    "src/features/discovery/components/property-listing-card.tsx",
  ]) {
    assert.match(read(file), /roomForIndianScript\(/, file);
  }
});
