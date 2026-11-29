const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

// 2026-11-28: Aadhaar verification by the tenant's own e-Aadhaar PDF or a photo of the card,
// checked on our backend against UIDAI's signature. Steps first, then the upload, then the check.
test("an Aadhaar check opens the file flow, not the Aadhaar App flow", () => {
  const router = read("src/features/compliance/verification-check-flow.tsx");
  assert.match(router, /serviceCode === "AADHAAR" \? <AadhaarFileCheckFlow/);
});

test("the steps say where to get the e-Aadhaar, then the upload (checked in place), then the result", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes('title="Get your e-Aadhaar"'));
  assert.ok(flow.includes("https://myaadhaar.uidai.gov.in"), "the official website");
  // Shortened to sit beside Continue in one row (user, 2026-11-29).
  assert.ok(flow.includes('label="UIDAI website"'));
  const order = ['{stage === "INSTRUCTIONS" ? (', '{stage === "UPLOAD" ? (', '{stage === "RESULT" && attempt ? ('].map((mark) => flow.indexOf(mark));
  assert.ok(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1])), "in that order");
});

test("a PDF asks for its password with the worked example", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("ARJU2001 if your name is Arjun and you were born in 2001"));
  assert.ok(flow.includes('type: "application/pdf"'), "the PDF picker");
  // The PDF only since 2026-11-28 (user): no photo picker.
  assert.ok(!flow.includes("launchImageLibraryAsync"), "no photo");
});

test("the upload goes to the backend, which reads and checks it", () => {
  const api = read("src/store/services/verification-api.ts");
  assert.ok(api.includes("/aadhaar-file`"));
  assert.ok(api.includes("fileBase64"));
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("return await new File(uri).base64();"), "on a phone");
  assert.ok(flow.includes("reader.readAsDataURL(blob)"), "and on the web");
  assert.ok(flow.includes("await readAsBase64(picked.uri)"));
  assert.ok(flow.includes("useVerifyAadhaarFileMutation"));
});

test("the upload offers the e-Aadhaar PDF alone, no attempts line, and a colour shield", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  const upload = flow.slice(flow.indexOf('{stage === "UPLOAD" ? ('), flow.indexOf('{stage === "RESULT" && attempt ? ('));
  assert.ok(!upload.includes(">or</Text>"), "no or: one way only (2026-11-28)");
  assert.ok(upload.includes("<UploadDocumentCard"), "the full upload card (2026-11-28)");
  assert.ok(!upload.includes("Uses one attempt"));
  assert.ok(flow.includes("<CheckHeader art={KycVerificationArt}"));
});

test("once a file is chosen only it shows, with a red bin inside the card", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  const upload = flow.slice(flow.indexOf('{stage === "UPLOAD" ? ('), flow.indexOf('{stage === "RESULT" && attempt ? ('));
  assert.ok(upload.indexOf("{picked ? (") < upload.indexOf("<UploadDocumentCard"), "the upload card only while nothing is chosen");
  const tile = flow.slice(flow.indexOf("function UploadedDocumentCard"));
  assert.ok(tile.includes("<DeleteIcon size={18} />"), "the bin, no box round it");
});

test("the server's refusal opens the alert, the missing password is the field's own error", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("setRefusal(errorMessage(error"));
  assert.ok(flow.includes("<AlertModal message={refusal}"));
  assert.ok(flow.includes('setPasswordError("Enter the PDF password.")'));
  assert.ok(flow.includes("error={passwordError ?? undefined}"));
  // The hint itself moved into its own modal (user, 2026-11-28), see below.
});

test("the PDF says its rules in a ? modal, and the picker holds to them", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("MOST_PDF_BYTES = 5 * 1024 * 1024") && !flow.includes("MOST_PHOTO_BYTES"));
  assert.ok(flow.includes('"The PDF is larger than 5 MB.'), "a big PDF is refused at once");
  assert.ok(flow.includes('title: "e-Aadhaar PDF"') && !flow.includes('title: "Photo of Aadhaar card"'), "the PDF's modal only");
  assert.ok(flow.includes("<InfoModal bottomUp"), "a bottom-up sheet");
  assert.ok(flow.includes("<InstructionPoint body={point}"), "numbered points");
  assert.ok(!flow.includes('detail="The QR side, close and sharp, without glare"'), "no glare line on the card");
});

test("the chosen file's name is cut with an ellipsis and its size always shows", () => {
  const tile = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  const detail = tile.slice(tile.indexOf("function UploadedDocumentCard"));
  assert.ok(detail.includes('ellipsizeMode="tail" numberOfLines={1}'), "the name cut");
  assert.ok(detail.includes("e-Aadhaar PDF · ${size}"), "the size always shows, on its own line under the name (2026-11-28)");
});

test("the result says nothing about attempts and puts its two buttons in one row", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  const result = flow.slice(flow.indexOf("<CheckResult"));
  assert.ok(result.includes("buttonsInRow"));
  const parts = read("src/features/compliance/verification-flow-parts.tsx");
  // Aadhaar has no limit on tries (user, 2026-11-28): null attempts left, retry always, no count.
  assert.ok(result.includes("attemptsLeft={null}"), "the Aadhaar file check has no limit");
  assert.ok(parts.includes("const canRetry = !verified && (unlimited || attemptsLeft > 0);"), "retry always when unlimited");
  assert.ok(parts.includes("{!verified && !hideAttempts && !unlimited ? ("), "no count when unlimited");
  assert.match(parts, /flexDirection: "row", gap: spacing\.sm \}\}>\s*<ActionButton label="Not now"[\s\S]{0,120}<ActionButton label="Try again"/);
});

// 2026-11-28: Verify failed on the phone while the server answered. A file upload
// gets its own long deadline, and each failure says what actually went wrong.
test("the Aadhaar upload keeps the normal deadline and names its failure", () => {
  const api = fs.readFileSync(path.join(__dirname, "..", "src/store/services/verification-api.ts"), "utf8");
  const call = api.slice(api.indexOf("verifyAadhaarFile:"), api.indexOf("verifyAadhaarFile:") + 600);
  // The user, 2026-11-28: no point in 90s, the normal deadline stands.
  assert.ok(!call.includes("timeout:"), "the app-wide deadline");
  const flow = fs.readFileSync(path.join(__dirname, "..", "src/features/compliance/aadhaar-file-check-flow.tsx"), "utf8");
  assert.ok(flow.includes("This file could not be opened on this phone"), "a file read failure says so");
  assert.ok(flow.includes('"TIMEOUT_ERROR"') && flow.includes('"FETCH_ERROR"'), "timeouts and lost connections say so");
});

// 2026-11-28: in Expo Go, File.base64 refuses the picker's copy (ERR_INVALID_PERMISSION).
test("a file the file system refuses is read through React Native's own reader", () => {
  const flow = fs.readFileSync(path.join(__dirname, "..", "src/features/compliance/aadhaar-file-check-flow.tsx"), "utf8");
  const fn = flow.slice(flow.indexOf("async function readAsBase64"), flow.indexOf("function sizeLabel"));
  assert.ok(/try \{\s*return await new File\(uri\)\.base64\(\);\s*\} catch/.test(fn), "the file system first, caught");
  assert.ok(fn.includes("readThroughFetch(uri)"), "then the fetch and FileReader way");
});

// 2026-11-28: while the file goes up, the tile says so and Verify cannot be pressed again.
test("the chosen file shows Uploading and Verify is blocked while it goes up", () => {
  const flow = fs.readFileSync(path.join(__dirname, "..", "src/features/compliance/aadhaar-file-check-flow.tsx"), "utf8");
  assert.ok(flow.includes("uploading={uploading}"), "the tile knows");
  assert.ok(flow.includes('"Uploading…"'), "and says so");
  assert.ok(/<ActionButton\s+disabled=\{!picked \|\| uploading\}[^]*?label=\{uploading \? "Uploading…" : "Verify"\}/.test(flow), "Verify blocked while uploading and with no file (user, 2026-11-28)");
  assert.ok(!flow.includes('setStage("VERIFYING")'), "no separate checking screen");
});

// 2026-11-28: the password hint lives in a bottom-up modal behind an i beside the label.
test("the PDF password format opens from an i beside the label, bottom up", () => {
  const flow = fs.readFileSync(path.join(__dirname, "..", "src/features/compliance/aadhaar-file-check-flow.tsx"), "utf8");
  const field = flow.slice(flow.indexOf('label="PDF password"') - 400, flow.indexOf('label="PDF password"') + 900);
  assert.ok(field.includes("labelAccessory={"), "beside the label");
  assert.ok(field.includes('accessibilityLabel="PDF password format"'), "the i");
  assert.ok(!field.includes("The first 4 letters of your name in capitals and your birth year, for example"), "no hint under the field");
  assert.ok(/<InfoModal bottomUp onClose=\{\(\) => setPasswordHelp\(false\)\} title="PDF password format">/.test(flow), "the bottom-up modal");
});

// 2026-11-28 (user): Aadhaar is checked offline for free, so it has no limit on
// tries. Attempts stay for paid checks (a PAN check through Decentro later).
test("Aadhaar has no limit on tries while paid checks keep their attempts", () => {
  const services = read("src/features/compliance/verification-services.tsx");
  const aadhaar = services.slice(services.indexOf('key: "AADHAAR"'), services.indexOf('key: "AADHAAR"') + 200);
  const pan = services.slice(services.indexOf('key: "PAN"'), services.indexOf('key: "PAN"') + 200);
  assert.ok(aadhaar.includes("limitedTries: false"), "Aadhaar unlimited");
  assert.ok(pan.includes("limitedTries: true"), "PAN keeps attempts");
  assert.ok(/service\.limitedTries \? \(\s*<AttemptStepper/.test(services), "the stepper only for a paid check");
  // Free, so no price anywhere and nothing beside it in the basket (user, 2026-11-28).
  assert.ok(aadhaar.includes("pricePaise: 0,"), "Aadhaar costs nothing");
  assert.ok(!services.includes("Unlimited tries"), "no Unlimited tries label");
  assert.ok(services.includes("{service.available && service.pricePaise > 0 ? ("), "no price on a free check in the catalogue");
  assert.ok(/\{service\.limitedTries \? \(\s*<Text[^>]*>\s*\{formatMoneyPaise\(service\.pricePaise\)\}\/attempt/.test(services), "no per-check price line for a free check");
  assert.ok(!services.includes('backgroundColor: "#2F6CD91A"'), "no fill round the Checks ordered icon");
  assert.ok(/\/attempt\s*<\/Text>\s*\) : \(\s*<Text[^>]*>Free of cost<\/Text>/.test(services), "Free of cost in place of the price");
  const sheet = read("src/features/compliance/provide-attempts-sheet.tsx");
  assert.ok(sheet.includes("return grant.limitedTries && catalogueEntry(grant)"), "no top-up for Aadhaar");
  const onboard = read("app/owner-onboard-tenant.tsx");
  assert.ok(onboard.includes(": { serviceCode: service.key }"), "Aadhaar is ordered without attempts");
  const api = read("src/store/services/verification-api.ts");
  assert.ok(api.includes("limitedTries: boolean;") && api.includes("attemptsRemaining: number | null;"));
  const section = read("src/features/tenancy/tenant-verification-section.tsx");
  assert.ok(section.includes("check.limitedTries && check.attemptsGranted !== null"), "no meter for Aadhaar");
});

// 2026-11-28 (user): verifying writes the Aadhaar DOB and gender to the account,
// but they lock only once the agreement is signed. Signing re-checks them.
test("DOB and gender lock at signing, and verifying refreshes the account", () => {
  const settings = read("app/account-settings.tsx");
  assert.ok(settings.includes("const locked = held?.detailsLocked === true;"), "DOB locks at signing");
  // Since 2026-11-28 (Verified tenant) the gender is fixed during a tenancy whatever its source.
  assert.ok(settings.includes("const genderLocked = held?.detailsLocked === true;"), "gender too");
  const auth = read("src/store/services/auth-api.ts");
  assert.ok(auth.includes("detailsLocked: boolean;"));
  const api = read("src/store/services/verification-api.ts");
  const call = api.slice(api.indexOf("verifyAadhaarFile:"), api.indexOf("verifyAadhaarFile:") + 200);
  assert.ok(call.includes('invalidatesTags: ["Verification", "Profile", "Compliance"]'), "the account and the deed show the Aadhaar values at once");
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("They are locked once you sign the agreement."));
});

// 2026-11-28 (user): the tenant's Aadhaar card wears the owner's purple fingerprint,
// and the Verify step pins Continue to signing under a Verification completed card.
test("the Aadhaar card wears the purple fingerprint and the done step pins its button", () => {
  const steps = read("src/features/compliance/tenant-onboarding-steps.tsx");
  // The ID card art with its tick or up arrow replaced the fingerprint (user, 2026-11-28).
  assert.ok(steps.includes('<IdentityCardArt size={40} status={done ? "verified" : "upload"} />'));
  assert.ok(!steps.includes("<AadhaarUploadArt"), "the upload art is gone from the card");
  // First the Identity verified card with Done, then this card and the pinned button (2026-11-28).
  assert.ok(steps.includes("{verificationDone && !openCheck ? <VerificationCompletedCard /> : null}"));
  assert.ok(steps.includes("const verifyFooter = step === \"verify\" && verificationDone;"), "pinned straight after a pass (2026-11-29)");
  assert.ok(steps.includes("onVerified={() => setOpenCheck(null)}"), "Done closes the check");
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  // Done only on the account's check; a tenancy pins Continue to signing (2026-11-29).
  assert.ok(/<\/Card>[\s\S]*\{stage === "RESULT" && verified && submit \? \(\s*<View[^>]*>\s*<ActionButton label="Done" onPress=\{onVerified\}/.test(flow), "Done below the card, account only");
  const parts = read("src/features/compliance/verification-flow-parts.tsx");
  assert.ok(parts.includes("{(verified && doneBelow) || (!verified && retryInFooter) ? null :"), "not inside it");
  assert.ok(/\{verifyFooter \? \(\s*<PinnedFooter bare solid>\s*<ActionButton label="Continue to signing"/.test(steps), "pinned, bare and solid");
  assert.ok((steps.match(/label="Continue to signing"/g) ?? []).length === 1, "only the pinned one");
});

// 2026-11-28 (user): while unsigned the Tenancy tab hides the tab bar, the header
// has a back button in a frosted circle, the declaration shows more of itself, and
// Decline / Accept and sign sit in the bare footer.
test("the unsigned Tenancy screen hides the tab bar and pins Decline and Accept and sign", () => {
  const steps = read("src/features/compliance/tenant-onboarding-steps.tsx");
  assert.ok(steps.includes("useHideTabBar(focused);"), "tab bar hidden while this screen shows");
  assert.ok(!steps.includes("aboveTabBar"), "footers sit at the screen edge now");
  assert.ok(steps.includes('accessibilityLabel="Back"') && steps.includes('backgroundColor: "rgba(255,255,255,0.18)"'), "frosted back circle");
  assert.ok(/<PinnedFooter bare solid>\s*<SigningActions signing=\{signing\} \/>/.test(steps), "the sign buttons pinned");
  assert.ok(steps.includes("<SigningDeclaration previewLines={9} signing={signing} />"), "more of the declaration");
  const view = read("src/features/compliance/agreement-acceptance-view.tsx");
  assert.ok(view.includes("export function useAgreementSigning("));
  const card = read("src/features/owner/onboard-verify-ui.tsx");
  assert.ok(card.includes("numberOfLines={previewLines}"), "the preview length is the caller's");
  const toast = read("src/components/toast.tsx");
  assert.ok(toast.includes('const overTabBar = useSegments()[0] === "(tabs)" && !tabBarHidden;'), "toast knows the bar is gone");
});

// 2026-11-28 (user): the Aadhaar check's buttons sit fixed at the foot of the
// screen: Open UIDAI website and Continue on the steps, Verify on the upload.
test("the Aadhaar check's buttons are fixed at the bottom through the footer slot", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("useFooterSlot("), "the flow hands its buttons to the slot");
  const footer = flow.slice(flow.indexOf("useFooterSlot("), flow.indexOf("useFooterSlot(") + 1600);
  assert.ok(footer.includes('label="UIDAI website"') && footer.includes('label="Continue"'), "steps buttons in it");
  assert.ok(footer.includes('<ActionButton label="Not now" onPress={onClose} variant="secondary" />') && footer.includes('<ActionButton label="Try again" onPress={retry} />'), "not verified pins its buttons (2026-11-29)");
  assert.ok(footer.includes('label={uploading ? "Uploading…" : "Verify"}'), "Verify in it");
  assert.ok((flow.match(/label="Continue"/g) ?? []).length === 1, "not also inline");
  const steps = read("src/features/compliance/tenant-onboarding-steps.tsx");
  assert.ok(steps.includes("<FooterSlotHost />"), "drawn outside the scroller");
  const slot = read("src/components/footer-slot.tsx");
  assert.ok(slot.includes("<PinnedFooter bare solid>"), "bare and solid, nothing under it (2026-11-29)");
});

// 2026-11-28 (user): verified shows as verified even before the lock, and the
// name carries a tick on the profile card.
test("account settings shows Verified before the lock and a tick beside a verified name", () => {
  const settings = read("app/account-settings.tsx");
  assert.ok(settings.includes("labelAccessory={held?.identityVerified ? <VerifiedFlag /> : undefined}"), "DOB tag once verified");
  assert.ok(settings.includes("labelAccessory={held?.genderVerified ? <VerifiedFlag /> : undefined}"), "gender tag once verified");
  assert.ok(settings.includes("disabled={locked}") && settings.includes("disabled={genderLocked}"), "still editable until signed");
  assert.ok(settings.includes("nameVerified={identityQuery.data?.identityVerified === true}"), "the card knows");
  assert.ok(/\{nameVerified \? \(\s*<BadgeCheck/.test(settings), "a tick beside the name, no word");
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("Your name, date of birth, gender and other details have been verified from your Aadhaar"));
});

// 2026-11-28: the unsigned deed names the tenant as their account holds them now,
// and a refused signing step reads the agreement again instead of staying stale.
test("the agreement is read again after verifying, a profile edit, or a refused signing step", () => {
  const verification = read("src/store/services/verification-api.ts");
  assert.ok(verification.includes('invalidatesTags: ["Verification", "Profile", "Compliance"],'));
  const auth = read("src/store/services/auth-api.ts");
  assert.ok((auth.match(/invalidatesTags: \["Profile", "Compliance"\]/g) ?? []).length >= 2, "profile and identity saves");
  const view = read("src/features/compliance/agreement-acceptance-view.tsx");
  assert.ok((view.match(/void agreementQuery\.refetch\(\);/g) ?? []).length >= 2, "code and accept failures refetch");
});

// 2026-11-28 (user): an e-KYC tenant's signing declaration adds that the Aadhaar was their own.
test("an e-KYC tenant signs the wording with the Aadhaar declaration, a manual one the plain wording", () => {
  const steps = read("src/features/compliance/tenant-onboarding-steps.tsx");
  assert.ok(steps.includes('const ekycPassed = !manualRoute && grants.some((grant) => grant.status === "VERIFIED");'));
  assert.ok(steps.includes('ekycPassed ? "TENANCY_AGREEMENT_ACCEPTANCE_EKYC" : "TENANCY_AGREEMENT_ACCEPTANCE"'));
  const view = read("src/features/compliance/agreement-acceptance-view.tsx");
  assert.ok(view.includes("useGetLegalStatementQuery(statementKey)"));
});

// 2026-11-28 (user): any document whose UIDAI signature does not check out is
// "Unverified document", without saying which check failed.
test("a document that fails UIDAI's signature is titled Unverified document", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes('errorCode(error) === "AADHAAR_UNVERIFIED_DOCUMENT" ? "Unverified document" : null'));
  assert.ok(flow.includes("<AlertModal message={refusal} onClose={() => { setRefusal(null); setRefusalTitle(null); }} title={refusalTitle ?? undefined} />"));
  const modal = read("src/components/alert-modal.tsx");
  assert.ok(modal.includes("title?: string;"), "the modal takes a title");
});

// 2026-11-28 (user): a full upload card in place of the small tile, and the
// hourly limit said in a pale red card with a red border under the check.
test("a full upload card, and the hourly limit in a pale red card under the check", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("<UploadDocumentCard"), "the full upload card");
  const card = flow.slice(flow.indexOf("function UploadDocumentCard"));
  assert.ok(card.includes('borderStyle: "dashed"') && card.includes('<IdentityCardArt size={64} status="upload" />'), "dashed, with the ID card upload art");
  assert.ok(flow.includes('errorCode(error) === "AADHAAR_CHECK_RATE_LIMITED"'), "the limit is told apart");
  assert.ok(/<\/Card>[\s\S]*\{rateLimited \? \(/.test(flow), "under the check card");
  const notice = flow.slice(flow.indexOf("{rateLimited ? ("), flow.indexOf("{rateLimited ? (") + 700);
  assert.ok(notice.includes("backgroundColor: colors.dangerSoft") && notice.includes("borderColor: colors.danger"), "pale red, red border");
});

// 2026-11-28 (user): a grey dashed section, not pressable, with a small black Choose file button.
test("the upload card is a grey dashed section and only its small black Choose file button picks", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  const card = flow.slice(flow.indexOf("function UploadDocumentCard"));
  assert.ok(/return \(\s*<View\s+style=\{\{\s*alignItems: "center",\s*backgroundColor: colors\.surfaceSunken,\s*borderColor: colors\.borderStrong,/.test(card), "a grey dashed View, not pressable");
  assert.ok(/accessibilityLabel="Choose file"[\s\S]{0,80}onPress=\{onPress\}[\s\S]{0,40}backgroundColor: colors\.ink,/.test(card), "the black button picks");
  assert.ok(card.includes("fontSize: 12.5 }}>Choose file<"), "smaller");
});

// 2026-11-28 (user): the chosen file shows in the upload card's style, not the old tile.
test("the chosen PDF shows in the upload card's style with its bin, and the old tile is gone", () => {
  const flow = read("src/features/compliance/aadhaar-file-check-flow.tsx");
  assert.ok(flow.includes("<UploadedDocumentCard"), "the chosen file's card");
  assert.ok(!flow.includes("function FileChoice"), "the old tile is gone");
  const card = flow.slice(flow.indexOf("function UploadedDocumentCard"));
  assert.ok(/return \(\s*<View\s+style=\{\{[\s\S]{0,80}backgroundColor: colors\.surfaceSunken,\s*borderColor: colors\.borderStrong,/.test(card), "grey, like the upload card, not pressable");
  assert.ok(card.includes('ellipsizeMode="tail" numberOfLines={1}'), "the name cut with an ellipsis");
  assert.ok(card.includes("<DeleteIcon size={18} />") && card.includes("<RingSpinner size={20} stroke={3} />"), "bin, or the spinner while it goes up");
});

// 2026-11-28 (user): Aadhaar is off the wallet. The charge notice shows only for a paid check.
test("the wallet notice shows only when a paid check is ordered", () => {
  const onboard = read("app/owner-onboard-tenant.tsx");
  assert.ok(onboard.includes('{verificationMode === "KYC" && verificationMaxPaise > 0 ? ('));
});
