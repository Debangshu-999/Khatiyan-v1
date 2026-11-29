const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

function load(file) {
  const source = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const module = { exports: {} };
  new Function("module", "exports", "require", outputText)(module, module.exports, require);
  return module.exports;
}

const { toolTileWidth } = load("src/features/tenancy/tool-tile-width.ts");

// 2026-11-27, at 125% display scale: the grid was 496.8px wide, onLayout said 497,
// and three 159px tiles plus two 10px gaps made 497, so the third tile wrapped.
test("three tiles and their gaps fit the real width when the measured width was rounded up", () => {
  const tile = toolTileWidth(497, 10);
  assert.ok(tile * 3 + 10 * 2 <= 496.8, `tile ${tile} overflows`);
});

test("the tiles still fill the row, a pixel or two short at most", () => {
  const tile = toolTileWidth(360, 8);
  assert.ok(360 - (tile * 3 + 16) <= 3, `tile ${tile} leaves a gap`);
});

test("no width yet means no tiles", () => {
  assert.equal(toolTileWidth(0, 8), 0);
});
