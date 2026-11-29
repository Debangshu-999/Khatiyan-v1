const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-27: concern history loaded 200 concerns before it opened.
test("concern history pages from the server, searches there, and loads as you scroll", () => {
  const screen = read("app/owner-concern-history.tsx");
  assert.match(screen, /const PAGE_SIZE = 15;/);
  assert.match(screen, /\{ page, propertyId, search: query, size: PAGE_SIZE \}/);
  assert.match(screen, /contentSize\.height - 480\) loadMore\(\)/);
  assert.match(screen, /<OwnerConcernQueueSkeleton \/>/);
  assert.doesNotMatch(screen, /size: 200|filterByConcernCode/);
  assert.match(read("src/store/services/concern-api.ts"), /params: search\?\.trim\(\) \? \{ page, search: search\.trim\(\), size \} : \{ page, size \}/);
});

// 2026-11-27: the skeleton did not show on opening. On the first render the
// query has not started fetching, so `isFetching` was false and the empty state
// flashed instead. It now keys on there being no result for this page and search.
test("the skeleton shows until the first page of this search has a result", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "app/owner-concern-history.tsx"), "utf8");
  assert.ok(/const firstLoad = page === 0 && !failed\s*&& \(historyQuery\.currentData === undefined \|\| \(items\.length === 0 && historyQuery\.currentData\.items\.length > 0\)\)/.test(source));
});

// 2026-11-27: "you are using the spinner in this screen not a skeleton". The next
// page loads behind a skeleton card too, never a spinner.
test("loading the next page shows a skeleton card, not a spinner", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "app/owner-concern-history.tsx"), "utf8");
  assert.ok(!source.includes("RingSpinner"), "no spinner");
  assert.ok(/pageData\?\.hasNext \? \(\s*<OwnerConcernQueueSkeleton rows=\{1\} \/>/.test(source), "skeleton row while more load");
});
