const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const staff = fs.readFileSync(path.join(__dirname, "..", "src/features/owner/staff-workspace.tsx"), "utf8");

// 2026-11-27: staff sheets' buttons in one row held at the bottom, red and gradient.
test("Edit staff member holds End employment (red) and Save member in one bottom row", () => {
  const sheet = staff.slice(staff.indexOf('title={member ? "Edit staff member"') - 600, staff.indexOf('title={member ? "Edit staff member"'));
  assert.match(sheet, /footer=\{/);
  assert.match(sheet, /label="Remove staff" onPress=\{onEnd\} variant="dangerFilled"/);
  assert.match(sheet, /label=\{saving \? "Saving" : "Save member"\}/);
});

test("End employment asks in a sentence with the name in bold and offers both ways in one row", () => {
  assert.match(staff, /Select how you want to end employment for <Text style=\{\{ color: colors\.ink, fontFamily: fonts\.sansBold \}\}>\{name\}<\/Text>/);
  assert.doesNotMatch(staff, /Choose an option/);
  assert.match(staff, /label="End now" onPress=\{\(\) => onPick\("now"\)\} variant="dangerFilled"/);
  assert.match(staff, /label="Schedule end" onPress=\{\(\) => onPick\("scheduled"\)\} variant="gradient"/);
});

test("End now and Schedule end hold their button at the bottom, with notice cards of their own", () => {
  assert.match(staff, /variant=\{scheduling \? "gradient" : "dangerFilled"\}/);
  assert.match(staff, /<EndNoticeCard[\s\S]*?tone="scheduled"/);
  assert.match(staff, /<EndNoticeCard[\s\S]*?tone="now"/);
});

// 2026-11-27: the red buttons carry a white delete glyph, the notice cards a wash and dots.
test("filled red buttons use the white delete glyph and the notice cards are washed with dots", () => {
  assert.match(staff, /function WhiteTrash\(props[^)]*\) \{\n  \/\/ Centred[\s\S]*?<Trash2 \{\.\.\.props\} inheritColor \/>/);
  assert.match(staff, /icon=\{WhiteTrash\} label="End now"/);
  assert.match(staff, /icon=\{scheduling \? CalendarCheck : WhiteTrash\}/);
  assert.match(staff, /<LinearGradient\n      colors=\{palette\.wash\}/);
});

test("Manager details holds Remove (red) and Edit (blue, right) at the bottom, Access permissions in the gradient", () => {
  assert.match(staff, /<ActionButton icon=\{WhiteTrash\} label="Remove" onPress=\{onRemove\} variant="dangerFilled" \/>\n          <ActionButton icon=\{Pencil\} label="Edit" onPress=\{onEdit\} variant="primary" \/>/);
  assert.match(staff, /label="Access permissions" onPress=\{onPermissions\} variant="gradient"/);
  assert.doesNotMatch(staff, /label="Remove manager"/);
});

// 2026-11-27: the three sheets redesigned into cards, Edit manager's Save held at the bottom.
test("manager details, edit manager and edit staff member are built from section cards", () => {
  assert.match(staff, /<PersonHeroCard/);
  assert.match(staff, /<SheetSection art=\{ShieldKeyArt\} title="Account">/);
  assert.equal((staff.match(/<SheetSection art=\{IdCardArt\} title="About them">/g) ?? []).length, 2);
  assert.equal((staff.match(/<SheetSection art=\{WalletArt\} title="Pay">/g) ?? []).length, 2);
  assert.match(staff, /footer=\{<ActionButton disabled=\{state\.isLoading \|\| empErrors\.blocked\} icon=\{Pencil\} label=\{state\.isLoading \? "Saving" : "Save"\}/);
  assert.doesNotMatch(staff, /Save manager employment/);
});

// 2026-11-27: the staff sheets are screens, with real navigation between them.
test("the staff flows are screens: the list pushes them, end returns to the list", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const screens = read("src/features/owner/staff-screens.tsx");
  for (const [route, component] of [
    ["owner-manager-details", "ManagerDetailsScreen"],
    ["owner-edit-manager", "EditManagerScreen"],
    ["owner-staff-member", "StaffMemberScreen"],
    ["owner-end-employment-confirm", "EndEmploymentConfirmScreen"],
  ]) {
    assert.match(read(`app/${route}.tsx`), new RegExp(`export default ${component};`), route);
    assert.match(read("app/_layout.tsx"), new RegExp(`name="${route}"`), route);
  }
  assert.match(staff, /pathname: "\/owner-manager-details"/);
  assert.match(staff, /pathname: "\/owner-staff-member"/);
  assert.match(screens, /pathname: "\/owner-edit-manager"/);
  assert.match(screens, /pathname: "\/owner-end-employment-confirm"/);
  assert.match(screens, /onClose=\{\(\) => router\.dismissTo\("\/owner-staff"\)\}/);
  assert.doesNotMatch(staff, /<ManagerDetailModal|<StaffMemberModal|<EndEmploymentSheet/);
  // The choice stays a sheet over the screen it came from (user, 2026-11-27).
  assert.ok(!fs.existsSync(path.join(__dirname, "..", "app/owner-end-employment.tsx")));
  assert.equal((screens.match(/<EndEmploymentChoiceSheet/g) ?? []).length, 2);
  assert.match(staff, /<Sheet onClose=\{onClose\} title="End employment">/);
});

// 2026-11-27: date labels match the other fields, Add manager uses the staff form's cards.
test("date fields share the field label, and Add manager is built from the same cards with Assign pinned", () => {
  assert.match(staff, /<Text style=\{\[type\.label, \{ color: colors\.muted \}\]\}>\{label\}<\/Text>/);
  assert.doesNotMatch(staff, /fontWeight: "700" \}\]\}>Working start date/);
  const add = fs.readFileSync(path.join(__dirname, "..", "app/owner-add-manager.tsx"), "utf8");
  for (const section of ['art={IdCardArt} title="About them"', 'art={WalletArt} title="Pay"', 'art={BriefcaseArt} title="Employment"']) {
    assert.ok(add.includes(`<SheetSection ${section}>`), section);
  }
  assert.match(add, /<PinnedFooter>\n        <ActionButton/);
});

// 2026-11-27: the Team tab's cards and rows, and past employees, redesigned.
test("Team cards have an art header with a rule and a borderless add, rows use the record row", () => {
  const parts = fs.readFileSync(path.join(__dirname, "..", "src/features/owner/staff-sheet-parts.tsx"), "utf8");
  const header = parts.slice(parts.indexOf("export function TeamCardHeader"));
  assert.match(header, /marginHorizontal: -spacing\.md/);
  assert.doesNotMatch(header, /borderColor: colors\.primary/);
  assert.match(staff, /art=\{BriefcaseArt\} onAction=\{\(\) => router\.push\("\/owner-add-manager"\)\} title="Managers"/);
  assert.match(staff, /art=\{TeamArt\}/);
  assert.match(staff, /tone="manager"/);
  assert.match(staff, /tone=\{\{ staffCategory: member\.categoryName \}\}/);
  assert.match(staff, /<InitialsAvatar name=\{item\.fullName\} size=\{48\} tone="past" \/>/);
  assert.match(staff, /<SheetFactRow art=\{BriefcaseArt\} first label="Service"/);
});

// 2026-11-27: category filter and payslips redesigned, team history a scrolling screen.
test("team history is a screen that loads as you scroll, with no Show more button", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const screens = read("src/features/owner/staff-screens.tsx");
  const history = screens.slice(screens.indexOf("export function TeamHistoryScreen"));
  assert.match(read("app/owner-team-history.tsx"), /export default TeamHistoryScreen;/);
  assert.match(read("app/_layout.tsx"), /name="owner-team-history"/);
  assert.match(history, /contentSize\.height - 480\) loadMore\(\)/);
  assert.doesNotMatch(history, /ListMoreButton|Show \$\{/);
  assert.match(staff, /pathname: "\/owner-team-history"/);
  assert.doesNotMatch(staff, /title="Team history"/);
});

test("staff category pills carry the folder, the filter rows their colour, payslips their new card", () => {
  const parts = fs.readFileSync(path.join(__dirname, "..", "src/features/owner/staff-sheet-parts.tsx"), "utf8");
  assert.match(parts, /<Folder color=\{colors\.muted\} size=\{10\}/);
  assert.match(staff, /const disc = all \? \(\["#14315F", "#2F5A96"\] as const\) : categoryColors\(label\);/);
  assert.match(staff, /<PaymentMethodPill method=\{payslip\.paymentMethod\} \/>/);
  assert.match(staff, /label=\{`Paid \$\{formatDate\(payslip\.paidOn\)\}`\}/);
});

// 2026-11-27: tab icons as outline/filled pairs of the same glyph; payroll months like payslips.
test("tab switchers pair the same glyph outlined and filled", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const icons = read("src/components/filled-tab-icons.tsx");
  for (const name of ["Property", "Person", "People", "MapPin", "Train", "Cash"]) {
    assert.match(icons, new RegExp(`Outline${name}TabIcon`), name);
    assert.match(icons, new RegExp(`Filled${name}TabIcon`), name);
  }
  assert.match(staff, /icon: OutlinePeopleTabIcon, label: "Team", selectedIcon: FilledPeopleTabIcon/);
  assert.match(staff, /icon: OutlineCashTabIcon, label: "Payroll", selectedIcon: FilledCashTabIcon/);
  assert.match(read("src/features/discovery/components/property-filter-modal.tsx"), /icon: OutlineTrainTabIcon, label: "Search along metro", selectedIcon: FilledTrainTabIcon/);
  assert.match(read("app/(tabs)/discovery.tsx"), /icon: OutlinePropertyTabIcon, label: "Properties", selectedIcon: FilledPropertyTabIcon/);
  assert.match(read("app/owner-concerns.tsx"), /icon: OutlinePersonTabIcon, label: "My concerns", selectedIcon: FilledPersonTabIcon/);
});

test("payroll months are cards like the payslips", () => {
  assert.match(staff, /<Text style=\{\[type\.caption, \{ color: colors\.muted \}\]\}>Net pay<\/Text>/);
  assert.match(staff, /<PayslipChip fit icon=\{CalendarCheck\} label=\{`Opened \$\{formatDayMonth\(month\.openedOn\)\}`\} \/>/);
});

// 2026-11-27: pay history chips on one line, payroll rows like Team rows, notes labelled, payslips in the gradient.
test("payroll rows, chips, notes and the payslips button", () => {
  assert.ok(staff.includes('<View style={{ flexDirection: "row", gap: spacing.xs }}>\n                <PayslipChip fit'));
  assert.ok(staff.includes('tone={target.kind === "MANAGER" ? "manager" : { staffCategory: target.person.categoryName }}'));
  assert.ok(staff.includes('label="View payslips"\n          onPress={() => setPayslipsOpen(true)}\n          variant="gradient"'));
  assert.ok(staff.includes('<Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold }}>Note: </Text>'));
});

// 2026-11-27: daily rows without weekdays, the account's actions under its payslip, a Pay history card.
test("salary account layout and the daily rows", () => {
  assert.ok(staff.includes('pay={`${formatMoneyPaise(person.salaryRatePaise)} / day × ${days} days`}'));
  const card = staff.slice(staff.indexOf("function SalaryAccountDetailCard("), staff.indexOf("function SalaryPayslips("));
  assert.ok(card.indexOf('label="Gross to date"') < card.indexOf("<SalaryPayslips months={[currentMonth]}"));
  assert.ok(card.indexOf("<SalaryPayslips months={[currentMonth]}") < card.indexOf('label="Record pay"'));
  assert.ok(card.includes("Every month's payslip for {cardName(account.holderName)}"));
});
