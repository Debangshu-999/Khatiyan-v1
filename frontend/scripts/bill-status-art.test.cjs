const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-28: unpaid = yellow clock, overdue = yellow clock in a red ring, upcoming = all-blue clock.
test("an unpaid bill wears a yellow clock, never the cross", () => {
  const card = read("src/features/billing/tenant-bill-card.tsx");
  const art = card.slice(card.indexOf("export function BillStatusArt"), card.indexOf("/** A ticket's quiet blue link"));
  assert.ok(art.includes(": UnpaidBillTicketArt;"), "the default, so UNPAID and claimed bills get the clock");
  assert.match(art, /"CANCELLED"\s*\?\s*UnpaidBillArt/, "the cross is kept for a cancelled bill only");
  const arts = read("src/components/control-art.tsx");
  assert.match(arts, /UnpaidBillTicketArt = art\("UnpaidBillTicketArt", <>\{receipt\(AMBER\)\}\{badge\(AMBER, clockFace/);
});

test("upcoming is blue through and through, overdue keeps its red ring", () => {
  const arts = read("src/components/control-art.tsx");
  const upcoming = arts.slice(arts.indexOf('UpcomingBillArt = art("UpcomingBillArt"'), arts.indexOf("/** Unpaid, not yet overdue"));
  assert.ok(upcoming.includes("receipt(BLUE)") && upcoming.includes('fill="#DBEAFE"') && upcoming.includes("stroke={BLUE}"));
  assert.match(arts, /OverdueBillTicketArt = art\("OverdueBillTicketArt", <>\{receipt\(RED\)\}\{ringedBadge\(AMBER, RED/);
});
