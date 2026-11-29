const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const thread = read("app/chat/[threadId].tsx");

// 2026-11-28: the chat thread's popups, keyboard, Add manager note and the new chat sheet.
test("the message menu is drawn in the screen's own window, placed from the screen root", () => {
  assert.ok(!thread.includes("<Modal"), "no Modal window to convert from");
  assert.ok(thread.includes("screenRoot.current?.measureInWindow((_x, rootY)"), "measured against the root");
  assert.ok(thread.includes("y: where.y - rootY"), "in the screen's space");
  assert.ok(!thread.includes("anchor.y + topInset"), "no inset guessed");
});

// The attach popover became a bottom sheet (user, 2026-11-29); the message menu keeps the shadow.
test("the message menu casts a soft shadow on all four sides, attach opens a sheet", () => {
  assert.equal((thread.match(/softShadow\(colors\.shadow, 0, 18, 0\.22\)/g) ?? []).length, 1);
  assert.ok(thread.includes("<AttachSheet"), "the attach sheet");
  assert.ok(!/shadowOffset: \{ height: [34]/.test(thread), "no heavy shadow underneath");
});

test("the keyboard slides the chat on the native thread from the moment of focus", () => {
  assert.ok(!thread.includes("useKeyboardRoom"), "no JS-driven padding room");
  assert.ok(thread.includes("onKeyboardComing("), "starts on focus");
  assert.ok((thread.match(/useNativeDriver: true/g) ?? []).length >= 2, "native transforms");
  assert.ok(thread.includes("transform: [{ translateY: listLift }]") && thread.includes("transform: [{ translateY: composerLift }]"));
});

test("Add manager says it once, beside an i, above Save", () => {
  const sheet = read("src/features/chat/chat-access-list-sheet.tsx");
  assert.ok(sheet.includes("Managers you add here can reply to the tenants on their property management chat."));
  assert.ok(!sheet.includes("Their own chats and enquiries are not affected."));
  assert.ok(sheet.indexOf("<Info ") < sheet.indexOf('label={saving ? "Saving…" : "Save changes"}'), "the note sits above the button");
});

// Each group a card, its drawing and title inside with a line under them, and no cross (user, 2026-11-29).
test("the new chat sheet is a fixed 60 percent, a card per group, no cross", () => {
  const picker = read("src/features/chat/contact-picker.tsx");
  assert.ok(picker.includes('size="sixty"'));
  assert.ok(picker.includes("closeHidden"), "no cross");
  assert.ok(!picker.includes("WaveDivider"), "no wavy headings");
  assert.ok(picker.includes('group.role === "MANAGER" ? <TeamArt size={24} /> : <PersonArt size={24} />'), "a drawing before each title");
  const tenants = read("src/features/chat/tenant-picker.tsx");
  assert.ok(tenants.includes("closeHidden") && tenants.includes("<PersonArt size={24} />"), "the tenant picker matches");
});
