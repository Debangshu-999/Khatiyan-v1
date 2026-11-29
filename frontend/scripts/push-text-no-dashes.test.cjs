const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// RULE (user, 2026-11-27): no push notification has a dash in its title or body.
// "Tenant checkout due today, inspect the room and collect keys", never "... - inspect ...".
const root = path.join(__dirname, "..", "..", "src", "main", "java", "com", "khatiyan", "d_modules");
const dirs = ["notification/listener", "reminder/service"].map((dir) => path.join(root, dir));

// String literals outside comments, read character by character: a cron string
// with a star and a slash in it fools a regex.
function literals(source) {
  const out = [];
  let i = 0;
  while (i < source.length) {
    const two = source.slice(i, i + 2);
    if (two === "//") {
      const end = source.indexOf("\n", i);
      if (end < 0) break;
      i = end;
      continue;
    }
    if (two === "/*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) break;
      i = end + 2;
      continue;
    }
    if (source.slice(i, i + 3) === '"""') {
      const end = source.indexOf('"""', i + 3);
      out.push(source.slice(i, end + 3));
      i = end + 3;
      continue;
    }
    if (source[i] === '"') {
      let j = i + 1;
      while (j < source.length && source[j] !== '"') j += source[j] === "\\" ? 2 : 1;
      out.push(source.slice(i, j + 1));
      i = j + 1;
      continue;
    }
    if (source[i] === "'") {
      i += source[i + 1] === "\\" ? 4 : 3;
      continue;
    }
    i += 1;
  }
  return out;
}

test("push titles and bodies carry no dashes", () => {
  const offenders = [];
  for (const dir of dirs) {
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith(".java"))) {
      for (const literal of literals(fs.readFileSync(path.join(dir, file), "utf8"))) {
        if (/—|–| - /.test(literal)) offenders.push(`${file}: ${literal}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});
