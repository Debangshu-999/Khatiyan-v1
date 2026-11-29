const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "src/components/brand-logo.tsx"), "utf8");
const screen = source.slice(source.indexOf("export function BrandLoadingScreen"));

// 2026-11-27: the mark's own amber window turns as the loading indicator, no spinner under it.
test("the loading screen has no spinner, the mark's window turns instead", () => {
  assert.doesNotMatch(source, /ActivityIndicator/);
  assert.match(screen, /<SpinningWindowMark size=\{LOADING_LOGO_SIZE\} \/>/);
  assert.match(screen, /Animated\.loop\(/);
  assert.match(screen, /outputRange: \["0deg", "360deg"\]/);
});

test("the turning window sits on a mark drawn without its own window", () => {
  assert.match(source, /splash-mark-light-no-window\.png/);
  assert.match(source, /splash-mark-dark-no-window\.png/);
  for (const name of ["splash-mark-light-no-window.png", "splash-mark-dark-no-window.png"]) {
    assert.ok(fs.existsSync(path.join(__dirname, "..", "assets/icons/brand", name)), name);
  }
});
