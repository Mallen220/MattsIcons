import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
import { parse, lint, ico, findSvgs } from "./build.mjs";

const svg = '<svg xmlns="x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M0 0h1"/></svg>';

test("every manifest entry has art", () => {
  const art = new Map([...findSvgs("reference"), ...findSvgs("icons")]);
  for (const name of Object.keys(JSON.parse(fs.readFileSync("manifest.json"))))
    assert.ok(art.has(name), name);
});
test("drawings never go over the artboard", async () => {
  for (const [name, file] of findSvgs("icons")) {
    const { viewBox, paint, body } = parse(fs.readFileSync(file, "utf8"), name);
    assert.equal(viewBox, "0 0 24 24", name);
    const attrs = Object.entries(paint).map(([k, v]) => `${k}="${v}"`).join(" ");
    const big = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="-4 -4 32 32" color="#000"><g ${attrs}>${body.replaceAll("currentColor", "#000")}</g></svg>`;
    const { data } = await sharp(Buffer.from(big)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
    const outside = data.some((a, i) => a > 60 && [i % 256, Math.floor(i / 256)].some((p) => p < 31 || p > 224));
    assert.ok(!outside, `${name} goes over the artboard`);
  }
});
test("lint rejects fixed colors and styles", () => {
  assert.throws(() => lint('<svg><path fill="#000"/></svg>', "a"));
  assert.throws(() => lint("<svg><style></style></svg>", "a"));
  lint(svg, "a");
  lint('<svg><path fill="#000"/></svg>', "a", true);
});
test("ico header", () => {
  const out = ico([[256, Buffer.from("png")]]);
  assert.deepEqual([out.readUInt16LE(4), out[6], out.readUInt32LE(18)], [1, 0, 22]);
});
