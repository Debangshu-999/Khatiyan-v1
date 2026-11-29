const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-28 (user): the Leads workspace is a Manage-tab module, "Leads", under
// Property & people, and no longer a tile on Home.
test("Leads is a Manage module under Property & people, opening the Leads workspace", () => {
  const modules = read("src/features/owner/owner-modules.ts");
  assert.match(modules, /\| "leads"/);
  const leads = modules.slice(modules.indexOf('key: "leads"') - 600, modules.indexOf('key: "leads"') + 200);
  assert.ok(leads.includes('route: "/owner-leads"') && leads.includes('title: "Leads"'));
  assert.ok(leads.includes("art: LeadsArt"));
  assert.match(read("src/features/owner/workspace-sort.ts"), /leads: "propertyPeople"/);
  assert.match(read("app/(tabs)/owner.tsx"), /leads: "/);
});

test("Home no longer carries the Leads workspace tile", () => {
  const home = read("app/(tabs)/index.tsx");
  assert.ok(!home.includes("<PropertyLeadsCard"));
  assert.ok(!home.includes("function PropertyLeadsCard"));
});
