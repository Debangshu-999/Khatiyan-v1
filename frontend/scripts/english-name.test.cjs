const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

/** People's names are English only (user, 2026-11-25). Same rule as the server's @EnglishName. */
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const helper = {};
new Function("exports", ts.transpileModule(read("src/features/forms/english-name.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText)(helper);

test("English names pass, other letters ask for English", () => {
  for (const name of ["Asha Roy", "Dr. A. Rao", "D'Souza", "Ram-Kumar", "  Asha  "]) {
    assert.equal(helper.englishNameError(name), null, name);
  }
  for (const name of ["José", "আশা রায়", "आशा", "Asha2", "-Asha", "Asha!"]) {
    assert.equal(helper.englishNameError(name), "Use English letters for names", name);
  }
});

test("a name field drops every letter that is not English, typed or pasted", () => {
  assert.equal(helper.keepEnglishNameLetters("আশা Roy"), " Roy");
  assert.equal(helper.keepEnglishNameLetters("आशा"), "");
  assert.equal(helper.keepEnglishNameLetters("José D'Souza-Rao Jr."), "Jos D'Souza-Rao Jr.");
  assert.equal(helper.keepEnglishNameLetters("Asha 2"), "Asha ");
});

test("blank is left to the form's own required check", () => {
  assert.equal(helper.englishNameError(""), null);
  assert.equal(helper.englishNameError("   "), null);
});

test("every form that saves a person's name runs the check", () => {
  for (const file of [
    "src/features/auth/auth-screen.tsx",
    "src/features/account/profile-edit-modal.tsx",
    "app/owner-onboard-tenant.tsx",
    "app/owner-add-manager.tsx",
    "src/features/owner/staff-workspace.tsx",
    "app/owner-external-visit.tsx",
    "app/owner-external-booking.tsx",
  ]) {
    assert.match(read(file), /englishNameError\(/, file);
    assert.match(read(file), /keepEnglishNameLetters\(/, file);
  }
});
