const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "src/features/owner/tenancy-list.tsx"), "utf8");

// 2026-11-27: on an indefinite stay's card, an end date replaces the start date;
// with no end date the start date shows. Fixed terms keep their start date.
test("an indefinite stay shows its end date in place of the start date", () => {
  assert.match(source, /const showEndDate = Boolean\(endDate\) && !\(tenancy\.fixedTerm && endDate === tenancy\.agreementEndDate\);/);
  assert.match(source, /const showStartDate = tenancy\.fixedTerm \|\| !showEndDate;/);
  assert.match(source, /\{showStartDate \? \([\s\S]{0,120}<TenancyMetric flex=\{1\} label="Start date"/);
});
