const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const chat = fs.readFileSync(path.join(__dirname, "..", "app/(tabs)/chat.tsx"), "utf8");

// 2026-11-27: a tenant who left and rejoined had the old stay's closed thread
// pinned, so the property chat read as closed. The pin is the current stay's.
test("the pinned property chat is the current stay's thread, not the first TEAM thread", () => {
  assert.match(chat, /thread\.kind === "TEAM" && thread\.originId === tenancy\.id/);
});

// 2026-11-28 (user): a tenant back at the same property sees ONE Property
// management chat. The earlier stay's chat there is not listed. Earlier stays at
// other properties stay readable in the personal list.
test("a returning tenant sees one property chat: the old stay's at the same property is not listed", () => {
  assert.match(chat, /const pastTeamThreads = threads\.filter\(\s*\(thread\) =>\s*thread\.kind === "TEAM" && thread !== teamThread && \(!tenancy \|\| thread\.propertyId !== tenancy\.propertyId\),?\s*\)/);
  assert.match(chat, /\.\.\.pastTeamThreads,/);
});
