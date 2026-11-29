const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// On a dev build, Metro serves an `import()` as a separate bundle fetched from the dev
// server at run time. Push then hung on a slow Metro and never asked for permission
// (2026-11-26). expo-notifications is loaded with a plain require, inside the bundle.
test("expo-notifications is never loaded with a dynamic import()", () => {
  for (const file of ["src/features/notifications/device-registration.ts", "src/features/notifications/push-handling.tsx"]) {
    assert.doesNotMatch(read(file), /(?<!typeof )import\("expo-notifications"\)(?!\.)/, file);
  }
});

test("one loader hands out expo-notifications", () => {
  const source = read("src/features/notifications/device-registration.ts");
  assert.match(source, /export function loadNotifications\(\)/);
  assert.match(source, /require\("expo-notifications"\)/);
});

// expo-notifications' native getDevicePushTokenAsync fires the push-token event on
// every call. A token listener that reads the token again re-fires itself forever:
// on 2026-11-26 that looped registerDevice until the backend answered 429.
test("the token listener uses the token it is handed and never fetches it again", () => {
  const source = read("src/features/notifications/push-handling.tsx");
  const listener = source.slice(source.indexOf("addPushTokenListener("));
  const body = listener.slice(0, listener.indexOf("});\n    });"));
  assert.match(body, /addPushTokenListener\(async \(\{ data \}\)/);
  assert.doesNotMatch(body, /currentDevicePushToken|getDevicePushTokenAsync/);
  assert.match(body, /lastToken/);
});
