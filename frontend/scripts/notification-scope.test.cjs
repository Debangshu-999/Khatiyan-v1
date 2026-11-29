const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// P3.10 (2026-11-27): the badge is counted on the server for the property in view.
test("the scoped badge asks the server with the property, not the whole feeds", () => {
  const filters = read("src/features/notifications/alert-filters.tsx");
  const badge = filters.slice(filters.indexOf("export function useScopedUnreadCount"));
  assert.match(badge, /\{ account: activeAccount, propertyId: selectedProperty\.id \}/);
  assert.doesNotMatch(badge, /useGetRecentNotificationsQuery|useGetOlderNotificationsQuery/);
});

test("the count url carries the property id", () => {
  const api = read("src/store/services/notification-api.ts");
  assert.match(api, /propertyId \? `propertyId=\$\{encodeURIComponent\(propertyId\)\}` : null/);
});
