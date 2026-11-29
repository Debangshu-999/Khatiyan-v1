const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "src/components/toast.tsx"), "utf8");

// 2026-11-27: toasts as a solid full-width banner near the bottom, a colour per
// type, a white disc with the mark and white bold text (user's reference).
test("each type has its own solid fill", () => {
  const fills = source.slice(source.indexOf("const TOAST_FILL"), source.indexOf("};", source.indexOf("const TOAST_FILL")));
  for (const tone of ["ok", "error", "warning"]) assert.match(fills, new RegExp(`${tone}: "#[0-9A-F]{6}"`), tone);
  const values = fills.match(/#[0-9A-F]{6}/g);
  assert.equal(new Set(values).size, 3, "three different colours");
});

test("the banner sits at the bottom, the full width", () => {
  const viewport = source.slice(source.indexOf("function ToastViewport"), source.indexOf("function ToastCard"));
  assert.ok(viewport.includes("insets.bottom + (overTabBar ? TAB_BAR_HEIGHT + spacing.sm : spacing.sm + 4)"), "just above the tab bar, else just above the screen edge");
  assert.ok(viewport.includes('useSegments()[0] === "(tabs)"'), "knows when the tab bar is showing");
  assert.ok(!viewport.includes("top: insets.top"), "no longer at the top");
  const card = source.slice(source.indexOf("function ToastCard"));
  assert.ok(card.includes("backgroundColor: TOAST_FILL[toast.tone]"), "solid fill");
  assert.ok(!card.includes('alignSelf: "flex-start"'), "full width, not hugging the text");
});

test("white text and a white disc carrying the mark", () => {
  const card = source.slice(source.indexOf("function ToastCard"));
  assert.ok(card.includes('color: "#FFFFFF"'), "white text");
  assert.ok(card.includes("<ToastMark"), "the mark");
});

test("over a screen with a pinned footer the toast sits just above the footer (user, 2026-11-27)", () => {
  const footer = fs.readFileSync(path.join(__dirname, "..", "src/components/pinned-footer.tsx"), "utf8");
  assert.ok(footer.includes("useFocusEffect"), "only the focused screen's footer counts");
  assert.ok(footer.includes("setBottomBar("), "the footer reports its height");
  const viewport = source.slice(source.indexOf("function ToastViewport"), source.indexOf("function ToastCard"));
  assert.ok(viewport.includes("useBottomBarHeight()"), "the toast reads it");
  assert.ok(viewport.includes("footerHeight > 0 ? footerHeight + spacing.sm"), "above the footer when there is one");
});

test("the bottom bar store keeps the tallest bar and forgets a removed one", () => {
  const ts = require("typescript");
  const vm = require("node:vm");
  const out = ts.transpileModule(fs.readFileSync(path.join(__dirname, "..", "src/components/bottom-bar-store.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(out, { exports, require: (name) => (name === "react" ? { useSyncExternalStore: () => 0 } : {}) });
  exports.setBottomBar("a", 90);
  exports.setBottomBar("b", 140);
  assert.equal(exports.bottomBarHeight(), 140);
  exports.setBottomBar("b", null);
  assert.equal(exports.bottomBarHeight(), 90);
  exports.setBottomBar("a", null);
  assert.equal(exports.bottomBarHeight(), 0);
});
