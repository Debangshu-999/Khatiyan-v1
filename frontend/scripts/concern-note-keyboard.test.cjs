const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-27: the concern screen's status note made room for the keyboard late,
// waiting on Android's keyboardDidShow. It now starts the moment the note takes focus.
test("the scroll view can make room from the moment an input takes focus", () => {
  const view = read("src/components/screen-scroll-view.tsx");
  assert.ok(view.includes("keyboardEarly"), "the opt-in");
  assert.ok(view.includes("onKeyboardComing("), "starts on focus");
  assert.ok(view.includes("onKeyboardLeaving("), "drops on blur");
  assert.ok(view.includes("expectedKeyboardHeight()"), "from the last measured keyboard");
  assert.ok(view.includes("useNativeDriver: true"), "slides on the native thread, no re-render");
  assert.ok(view.includes("<KeyboardLift active={keyboardEarly} lift={lift}>"), "the page is lifted");
});

test("the concern screen uses it, and its dead keyboard hooks are gone", () => {
  const screen = read("app/owner-concern-detail.tsx");
  assert.match(screen, /<ScreenScrollView[\s\S]{0,450}keyboardEarly/);
  assert.ok(!screen.includes("useKeyboardRoom"), "no unused room");
  assert.ok(screen.includes("keyboardRevealRef={noteBlock}"), "the note and its Save button rise as one block");
  assert.ok(screen.includes("<View ref={noteBlock}"), "the block");
  assert.ok(!screen.includes("useRevealInputScroll"), "no unused reveal");
});
