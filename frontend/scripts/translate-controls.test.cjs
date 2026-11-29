const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

/** The Translate link (chat) and button (profile, nearby place), 2026-11-25. */
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const jsx = (type, props) => ({ type, props });
const controls = {};
vm.runInNewContext(ts.transpileModule(read("src/features/translation/translate-controls.tsx"), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
}).outputText, {
  exports: controls,
  require(name) {
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "react-native") return { Text: "Text", View: "View" };
    if (name === "lucide-react-native") return { Languages: "LanguagesIcon" };
    if (name === "@/components/animated-pressable") return { AnimatedPressable: "Pressable" };
    if (name === "@/theme/use-theme") return { useTheme: () => ({ colors: { muted: "muted", primary: "blue", surface: "white" }, fonts: { sansBold: "Bold", sansMedium: "Medium" } }) };
    if (name === "@/theme/spacing") return { spacing: { xs: 6, sm: 10 } };
    throw new Error(`unexpected require ${name}`);
  },
});

const texts = (node, out = []) => {
  if (Array.isArray(node)) node.forEach((child) => texts(child, out));
  else if (typeof node === "string") out.push(node);
  else if (node && typeof node === "object") texts(node.props?.children, out);
  return out;
};
const translation = (overrides) => ({ busyLabel: null, canTranslate: true, shown: (t) => t, toggle: () => {}, translated: false, ...overrides });

test("the chat link reads Translate, then Show original, and says what it is doing", () => {
  assert.deepEqual(texts(controls.TranslateLink({ translation: translation() })), ["Translate"]);
  assert.deepEqual(texts(controls.TranslateLink({ translation: translation({ translated: true }) })), ["Show original"]);
  // Just "Translating…" while it works, the language download included (user, 2026-11-28).
  assert.deepEqual(texts(controls.TranslateLink({ translation: translation({ busyLabel: "Downloading Bengali, one time…" }) })), ["Translating…"]);
});

test("the chat link is small and blue (user, 2026-11-28)", () => {
  const label = controls.TranslateLink({ translation: translation() }).props.children;
  assert.equal(label.props.style.color, "blue");
  assert.ok(label.props.style.fontSize <= 11.5);
});

test("the chat link sits under the bubble, not inside it (user, 2026-11-28)", () => {
  const bubble = read("src/features/chat/message-bubble.tsx");
  const link = bubble.indexOf("<TranslateLink translation={translation} />");
  assert.ok(link > bubble.lastIndexOf("{pending ? \"Sending\""), "after the bubble's own content");
  assert.ok(link < bubble.indexOf("{seen ? ("), "above the Seen line");
});

test("the modal button reads Translate to English, then Show original", () => {
  assert.ok(texts(controls.TranslateButton({ translation: translation() })).includes("Translate to English"));
  assert.ok(texts(controls.TranslateButton({ translation: translation({ translated: true }) })).includes("Show original"));
});

test("nothing renders where there is nothing to translate or no translator", () => {
  assert.equal(controls.TranslateLink({ translation: translation({ canTranslate: false }) }), null);
  assert.equal(controls.TranslateButton({ translation: translation({ canTranslate: false }) }), null);
});

test("chat, the property profile and the nearby-place view translate their texts", () => {
  for (const file of [
    "src/features/chat/message-bubble.tsx",
    "src/features/discovery/components/property-profile.tsx",
    "src/features/discovery/components/nearby-place-card.tsx",
  ]) {
    const source = read(file);
    assert.match(source, /useTranslation\(/, file);
    assert.match(source, /\.shown\(/, file);
    assert.match(source, /<Translate(Link|Button)( bare)? translation=/, file);
  }
});

test("the bare Translate button has no border or fill and is smaller (user, 2026-11-28)", () => {
  const button = controls.TranslateButton({ bare: true, translation: translation() });
  assert.equal(button.props.style.borderWidth, 0);
  assert.equal(button.props.style.backgroundColor, "transparent");
  const label = button.props.children.find((child) => child && child.type === "Text");
  assert.ok(label.props.style.fontSize <= 12);
});

test("the property profile shows its headline above the description, Translate under them (user, 2026-11-28)", () => {
  const profile = read("src/features/discovery/components/property-profile.tsx");
  // Name, then the address, then the About card with the headline, description and Translate.
  const address = profile.indexOf("{translation.shown(addressLine)}");
  const about = profile.indexOf("<AboutCard");
  assert.ok(address > 0 && about > address, "the About card under the address");
  // The address is read-only with the account screen's pin, no Directions (user, 2026-11-28).
  const top = profile.slice(profile.indexOf("translation.shown(property.name)}"), about);
  assert.ok(top.includes("<MapPinArt size={20} />") && !top.includes("Directions") && !top.includes("onPress={openDirections}"));
  assert.ok(profile.includes("headline={property.headline ? translation.shown(property.headline) : null}"));
  assert.ok(profile.includes("translate={<TranslateButton bare translation={translation} />}"));
  const card = profile.slice(profile.indexOf("function AboutCard"));
  assert.ok(card.indexOf("{headline}") < card.indexOf("{description}") && card.indexOf("{description}") < card.indexOf("{translate}"), "headline, description, Translate");
  assert.ok(!/width: 4 \}\} \/>/.test(card), "no accent bar beside the headline");
  // A warm gradient header with the coloured quote, the card bordered all round (2026-11-28).
  assert.ok(card.includes("<LinearGradient") && card.includes("colors={ABOUT_WELCOME}"), "gradient header");
  assert.ok(card.includes("color: ABOUT_QUOTE"), "coloured quote");
  assert.ok(/borderColor: colors\.borderStrong,[\s\S]{0,160}borderWidth: 1,\s*overflow: "hidden"/.test(card), "bordered all round");
  assert.ok(profile.includes("useTranslation([property.name, addressLine, property.headline, description"), "the headline is translated too");
  assert.ok(!/property\.description \|\|\s*property\.headline \|\|/.test(profile), "the headline no longer stands in for the description");
});

test("the property name has a coloured building before it and is a little smaller (user, 2026-11-28)", () => {
  const profile = read("src/features/discovery/components/property-profile.tsx");
  const name = profile.slice(profile.indexOf("<PropertyBuildingArt"), profile.indexOf("translation.shown(property.name)}") + 40);
  assert.ok(name.includes("<PropertyBuildingArt size={30} />"), "the building first");
  // The building and the pin share one column, so the address starts under the name.
  assert.ok((profile.match(/width: ICON_COLUMN/g) ?? []).length === 2, "one icon column for both");
  assert.ok(/fontSize: 24,/.test(name), "smaller than 28");
  assert.ok(read("src/components/control-art.tsx").includes('export const PropertyBuildingArt = art("PropertyBuildingArt"'));
});
