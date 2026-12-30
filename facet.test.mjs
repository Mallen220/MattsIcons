import test from "node:test";
import assert from "node:assert/strict";
import { facet, parsePath } from "./facet.mjs";

const numbers = (svg) => svg.match(/ d="([^"]*)"/)[1].match(/-?[\d.]+/g).map(Number);
const commands = (svg) => svg.match(/ d="([^"]*)"/)[1].replace(/[^A-Z]/g, "");

test("a circle becomes a flat-topped hexagon, keeping its paint", () => {
  const at = facet('<circle cx="12" cy="12" r="10" fill="none"/>');
  assert.equal(commands(at(0)), "MCCCCCCZ");
  assert.equal(commands(at(1)), commands(at(0)));
  assert.match(at(1), / fill="none"\/>/);
  const [x, y] = numbers(at(1));
  assert.deepEqual([x, y], [22.7, 12]);
});

test("a corner between straight edges gets a half-size cut", () => {
  const at = facet('<path d="M2 2H14c4 0 6 2 6 6V20"/>');
  assert.equal(commands(at(0)), "MLCL");
  const [, , lx, ly, , , , , cx, cy] = numbers(at(1));
  assert.deepEqual([lx, ly, cx, cy], [17, 2, 20, 5]);
});

test("a half circle drawn as two curves is cut as one", () => {
  const at = facet('<path d="M8 8c0-2.21 1.79-4 4-4s4 1.79 4 4"/>');
  assert.equal(commands(at(1)), "MCCC");
});

test("relative and shorthand commands are read", () => {
  const [sub] = parsePath("M1,1h2v2l1-1s1 1 2 0z");
  assert.equal(sub.closed, true);
  assert.deepEqual(sub.segs.at(-1).p[3], [1, 1]);
});

test("the loose ends of a cut circle sit on the same hexagon", () => {
  // three quarters of a circle of radius 10, open at the bottom left
  const at = facet('<path d="M2 12C2 6.48 6.48 2 12 2S22 6.48 22 12S17.52 22 12 22"/>');
  const n = numbers(at(1));
  assert.ok(Math.abs(n.at(-1) - (12 + 10 * 1.07 * Math.cos(Math.PI / 6))) < 0.01, "the end at the bottom is on the flat face");
});

test("a curve end stays on the arrowhead drawn there", () => {
  const at = facet('<path d="M3 12C3 7.03 7.03 3 12 3S21 7.03 21 12S16.97 21 12 21M8 21H12V17"/>');
  const n = at(1).match(/ d="([^"]*?)M8/)[1].match(/-?[\d.]+/g).map(Number);
  assert.ok(Math.hypot(n.at(-2) - 12, n.at(-1) - 21) < 0.05);
});

test("a quarter wedge stays round-sided, not a single cut", () => {
  const at = facet('<path d="M12 12V4C16.42 4 20 7.58 20 12Z"/>');
  assert.equal(commands(at(1)), "MLCCLZ");
});

test("a quarter circle drawn as two halves keeps both", () => {
  const h = Math.SQRT1_2 * 8, k = (4 / 3) * Math.tan(Math.PI / 16) * 8, c = Math.SQRT1_2 * k;
  const d = `M20 12C20 ${12 + k} ${12 + h + c} ${12 + h - c} ${12 + h} ${12 + h}C${12 + h - c} ${12 + h + c} ${12 + k} 20 12 20`;
  const soft = facet(`<path d="${d}"/>`)(0).match(/ d="([^"]*)"/)[1];
  assert.match(soft, /12 20$/); // ends where the second half ended
});
