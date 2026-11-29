const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

// 2026-11-28: no Get started screen. A fresh install opens on sign-up; once someone
// has signed up or signed in on this install, the app opens on sign-in.
test("the Get started screen is gone", () => {
  assert.ok(!fs.existsSync(path.join(root, "app/get-started.tsx")), "no route file");
  assert.ok(!read("app/_layout.tsx").includes('name="get-started"'), "no stack entry");
  assert.ok(!read("app/index.tsx").includes("/get-started"), "never sent there");
});

test("a fresh install opens on sign-up, afterwards on sign-in", () => {
  const index = read("app/index.tsx");
  assert.ok(index.includes('"/auth?mode=signup"'), "sign-up first");
  assert.ok(index.includes("settings.hasSignedIn"), "remembers a sign-up or sign-in");
  const screen = read("src/features/auth/auth-screen.tsx");
  assert.match(screen, /useState<AuthMode>\(params\.mode === "signup" \? "signup" : "login"\)/);
  const persist = screen.slice(screen.indexOf("async function persistTokenSession"), screen.indexOf("async function persistTokenSession") + 1600);
  assert.ok(persist.includes("saveHasSignedIn()"), "set on every successful sign-up or sign-in");
});

test("sign-up asks for phone and name only, no email", () => {
  const step = read("src/features/auth/steps/signup-step.tsx");
  assert.ok(!/email/i.test(step.replace(/\/\*[\s\S]*?\*\//g, "")), "no email field or prop");
  const screen = read("src/features/auth/auth-screen.tsx");
  assert.ok(!screen.includes("signupEmail"), "no sign-up email state");
  assert.match(screen, /registerUser\(\{ phone: signupPhone, fullName: fullName\.trim\(\) \}\)/);
});
