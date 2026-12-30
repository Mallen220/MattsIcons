// Derives the faceted (D) end of the shape slider from a soft (B) drawing.
// facet(body) returns at(t): the same SVG body with every curve t of the way to straight cuts.
// shortcut: no A/T commands or transforms (Illustrator writes neither for these); add if it throws.

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const line = (p, q) => ({ p: [p, p, q, q], straight: true });
const cubic = (a, b, c, d) => ({ p: [a, b, c, d] });
const bez = ([a, b, c, d], t) => mix(mix(mix(a, b, t), mix(b, c, t), t), mix(mix(b, c, t), mix(c, d, t), t), t);

function arcPiece([cx, cy], r, a0, a1) {
  const at = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const k = (4 / 3) * Math.tan((a1 - a0) / 4) * r, p = at(a0), q = at(a1);
  return cubic(p, [p[0] - k * Math.sin(a0), p[1] + k * Math.cos(a0)], [q[0] + k * Math.sin(a1), q[1] - k * Math.cos(a1)], q);
}

export function parsePath(d) {
  const tokens = d.match(/[a-zA-Z]|-?(\d*\.\d+|\d+\.?)(e-?\d+)?/g) ?? [];
  const subpaths = [];
  let i = 0, cmd, cur = [0, 0], start = cur, ctrl, quad, sub;
  const num = () => Number(tokens[i++]);
  const point = (rel) => { const x = num(), y = num(); return rel ? [cur[0] + x, cur[1] + y] : [x, y]; };
  const push = (seg) => {
    if (!sub) subpaths.push((sub = { segs: [], closed: false }));
    sub.segs.push(seg);
    cur = seg.p[3];
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const last = ctrl;
    ctrl = undefined;
    if (C === "M") { cur = start = point(rel); sub = undefined; cmd = rel ? "l" : "L"; }
    else if (C === "L") push(line(cur, point(rel)));
    else if (C === "H") { const x = num(); push(line(cur, [rel ? cur[0] + x : x, cur[1]])); }
    else if (C === "V") { const y = num(); push(line(cur, [cur[0], rel ? cur[1] + y : y])); }
    else if (C === "C") { const a = point(rel), b = point(rel), q = point(rel); ctrl = b; push(cubic(cur, a, b, q)); }
    else if (C === "S") { const a = last ? mix(last, cur, 2) : cur, b = point(rel), q = point(rel); ctrl = b; push(cubic(cur, a, b, q)); }
    else if (C === "Q") { quad = point(rel); const q = point(rel); push(cubic(cur, mix(cur, quad, 2 / 3), mix(q, quad, 2 / 3), q)); }
    else if (C === "Z") {
      if (sub && dist(cur, start) > 0.001) push(line(cur, start));
      if (sub) sub.closed = true;
      cur = start; sub = undefined; cmd = undefined;
    } else throw new Error(`unsupported path command ${cmd}`);
  }
  return subpaths;
}

// The circle a curve lies on, or null. Soft corners are deliberately not circles.
function circleOf(seg) {
  if (seg.straight) return null;
  const [a, b, c] = [0, 0.5, 1].map((t) => bez(seg.p, t));
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-6) return null;
  const sq = (p) => p[0] ** 2 + p[1] ** 2;
  const o = [(sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d,
    (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d];
  const r = dist(o, a);
  if ([0.2, 0.8].some((t) => Math.abs(dist(o, bez(seg.p, t)) - r) > Math.min(0.012 * r, 0.04))) return null;
  const angle = (p) => Math.atan2(p[1] - o[1], p[0] - o[0]);
  const step = (p, q) => Math.atan2(Math.sin(angle(q) - angle(p)), Math.cos(angle(q) - angle(p)));
  return { o, r, from: angle(a), sweep: step(a, b) + step(b, c) };
}

// Join neighbouring curves on one circle into one arc, so a half circle is cut as a whole.
function arcs(segs, closed) {
  const same = (a, b) => a && b && dist(a.o, b.o) < 0.08 && Math.abs(a.r - b.r) < 0.08 && a.sweep * b.sweep > 0;
  const items = segs.map((seg) => ({ seg, arc: circleOf(seg) }));
  if (closed) { // begin at a break, so an arc is never split across the start point
    const k = items.findIndex((it, i) => !same(items.at(i - 1).arc, it.arc));
    if (k > 0) items.push(...items.splice(0, k));
  }
  const out = [];
  for (const it of items) {
    const prev = out.at(-1);
    if (prev && same(prev.arc, it.arc)) {
      prev.arc = { ...prev.arc, sweep: prev.arc.sweep + it.arc.sweep, joined: true };
      // the joined curve has to reach the last end, or a short arc treated as a corner loses a piece
      const { o, r, from, sweep } = prev.arc, [, c1, c2] = arcPiece(o, r, from, from + sweep).p;
      prev.seg = cubic(prev.seg.p[0], c1, c2, it.seg.p[3]);
    }
    else out.push(it);
  }
  return out;
}

const SIXTH = Math.PI / 3;

// Returns {b, d}: two lists of subpaths with identical commands.
// held(p): another stroke ends at p, so a curve ending there must not move off it
function facetPath(data, held) {
  const b = [], d = [];
  for (const { segs, closed } of parsePath(data)) {
    const pieces = [];
    const items = arcs(segs, closed);
    const round = closed && items.length === 1 && items[0].arc && Math.abs(items[0].arc.sweep) > 6.2;
    for (const [k, { seg, arc }] of items.entries()) {
      // Rounded corners run smoothly into their edges; a wedge of a circle meets them at an angle.
      const kinked = arc && [[items[k - 1] ?? (closed && items.at(-1)), 0], [items[k + 1] ?? (closed && items[0]), 1]].some(([near, end]) => {
        if (!near?.seg?.straight) return false;
        const at = end ? [seg.p[2], seg.p[3]] : [seg.p[0], seg.p[1]], edge = [near.seg.p[0], near.seg.p[3]];
        const [u, v] = [at, edge].map(([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0]));
        return dist(...edge) > 0.01 && Math.abs(Math.sin(u - v)) > 0.3;
      });
      // two curves making one hook at a loose end keep a hexagon turn instead of one slash
      const hook = arc?.joined && !closed && (k === 0 || k === items.length - 1);
      const corner = !seg.straight && (!arc || (Math.abs(arc.sweep) <= 1.75 && !kinked && !hook));
      if (seg.straight) pieces.push({ b: seg.p, d: [seg.p[0], seg.p[3]], straight: true });
      else if (corner) pieces.push({ b: seg.p, d: [seg.p[0], seg.p[3]], corner: true });
      else {
        // Arcs turn at the corners of a flat-topped hexagon; their ends stay put.
        const n = Math.sign(arc.sweep), from = round ? 0 : arc.from, to = from + (round ? n * 2 * Math.PI : arc.sweep);
        const turns = [from];
        for (let a = SIXTH * (n > 0 ? Math.ceil(from / SIXTH) : Math.floor(from / SIXTH)); n * (to - a) > 0.26; a += n * SIXTH)
          if (n * (a - from) > 0.26) turns.push(a);
        turns.push(to);
        // A loose end (a gap or an opening) sits on the hexagon, so a cut circle still matches a whole one.
        const loose = (i, p) => !closed && ((i === 0 && k === 0) || (i === turns.length - 1 && k === items.length - 1)) && !held(p);
        const face = (a) => Math.cos(Math.PI / 6) / Math.cos(((a % SIXTH) + SIXTH) % SIXTH - Math.PI / 6);
        const on = (a, i) => {
          const r = arc.r * (round || (i > 0 && i < turns.length - 1) ? 1.07 : loose(i, [arc.o[0] + arc.r * Math.cos(a), arc.o[1] + arc.r * Math.sin(a)]) ? 1.07 * face(a) : 1);
          return [arc.o[0] + r * Math.cos(a), arc.o[1] + r * Math.sin(a)];
        };
        for (let i = 1; i < turns.length; i++)
          pieces.push({ b: arcPiece(arc.o, arc.r, turns[i - 1], turns[i]).p, d: [on(turns[i - 1], i - 1), on(turns[i], i)] });
      }
    }
    // A corner between two straight edges gets a cut half its size, and the edges stretch to meet it.
    pieces.forEach((piece, i) => {
      const before = closed ? pieces.at(i - 1) : pieces[i - 1];
      const after = closed ? pieces[(i + 1) % pieces.length] : pieces[i + 1];
      // Both neighbours must be straight, or gone because a gap took that edge away.
      if (!piece.corner || (!before && !after) || (before && !before.straight) || (after && !after.straight)) return;
      const [p0, c1, c2, p3] = piece.b;
      const u = [c1[0] - p0[0], c1[1] - p0[1]], v = [c2[0] - p3[0], c2[1] - p3[1]];
      const det = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(det) < 1e-6) return;
      const s = ((p3[0] - p0[0]) * v[1] - (p3[1] - p0[1]) * v[0]) / det;
      const V = [p0[0] + u[0] * s, p0[1] + u[1] * s];
      piece.d = [before ? mix(V, p0, 0.5) : p0, after ? mix(V, p3, 0.5) : p3]; // an open end never moves
      if (before) before.d[1] = piece.d[0];
      if (after) after.d[0] = piece.d[1];
    });
    const soft = [["M", pieces[0].b[0]]], hard = [["M", pieces[0].d[0]]];
    for (const { b: p, d: q, straight } of pieces) {
      if (straight) { soft.push(["L", p[3]]); hard.push(["L", q[1]]); }
      else { soft.push(["C", p[1], p[2], p[3]]); hard.push(["C", mix(q[0], q[1], 1 / 3), mix(q[0], q[1], 2 / 3), q[1]]); }
    }
    if (closed) { soft.push(["Z"]); hard.push(["Z"]); }
    b.push(...soft); d.push(...hard);
  }
  return { b, d };
}

const write = ({ b, d }, t) => b.map(([cmd, ...points], i) =>
  cmd + points.map((p, k) => mix(p, d[i][k + 1], t).map((v) => +v.toFixed(3)).join(" ")).join(" ")).join("");

const KAPPA = 0.5522847;
const ellipse = (cx, cy, rx, ry) =>
  `M${cx + rx} ${cy}C${cx + rx} ${cy + ry * KAPPA} ${cx + rx * KAPPA} ${cy + ry} ${cx} ${cy + ry}` +
  `C${cx - rx * KAPPA} ${cy + ry} ${cx - rx} ${cy + ry * KAPPA} ${cx - rx} ${cy}` +
  `C${cx - rx} ${cy - ry * KAPPA} ${cx - rx * KAPPA} ${cy - ry} ${cx} ${cy - ry}` +
  `C${cx + rx * KAPPA} ${cy - ry} ${cx + rx} ${cy - ry * KAPPA} ${cx + rx} ${cy}Z`;

const GEOMETRY = ["d", "points", "x", "y", "width", "height", "rx", "ry", "cx", "cy", "r", "x1", "y1", "x2", "y2"];

function toPath(tag, a) {
  const n = (k) => Number(a[k] ?? 0);
  if (tag === "path") return a.d;
  if (tag === "line") return `M${n("x1")} ${n("y1")}L${n("x2")} ${n("y2")}`;
  if (tag === "polyline" || tag === "polygon") return `M${a.points.trim()}${tag === "polygon" ? "Z" : ""}`;
  if (tag === "circle") return ellipse(n("cx"), n("cy"), n("r"), n("r"));
  if (tag === "ellipse") return ellipse(n("cx"), n("cy"), n("rx"), n("ry"));
  const x = n("x"), y = n("y"), w = n("width"), h = n("height");
  const r = Math.min(Number(a.rx ?? a.ry ?? 0), w / 2, h / 2), k = r * (1 - KAPPA);
  if (!r) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  return `M${x + r} ${y}H${x + w - r}C${x + w - k} ${y} ${x + w} ${y + k} ${x + w} ${y + r}` +
    `V${y + h - r}C${x + w} ${y + h - k} ${x + w - k} ${y + h} ${x + w - r} ${y + h}` +
    `H${x + r}C${x + k} ${y + h} ${x} ${y + h - k} ${x} ${y + h - r}` +
    `V${y + r}C${x} ${y + k} ${x + k} ${y} ${x + r} ${y}Z`;
}

export function facet(body) {
  if (/\stransform=/.test(body)) throw new Error("transforms are not supported: expand them in Illustrator");
  const parts = body.split(/<(path|line|polyline|polygon|circle|ellipse|rect)\b([^>]*?)\/>/);
  const shapes = [];
  for (let i = 1; i < parts.length; i += 3) {
    const attrs = Object.fromEntries([...parts[i + 1].matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const paint = Object.entries(attrs).filter(([k]) => !GEOMETRY.includes(k)).map(([k, v]) => ` ${k}="${v}"`).join("");
    shapes.push({ data: toPath(parts[i], attrs), paint });
  }
  const joints = shapes.flatMap((s) => parsePath(s.data).flatMap((sub) => sub.segs.flatMap((g) => [g.p[0], g.p[3]].map((p) => ({ p, sub })))
  ));
  // an end counts as held when more strokes meet there than the curve's own
  const held = (p) => joints.filter((j) => dist(j.p, p) < 0.05).length > 1;
  for (const s of shapes) Object.assign(s, facetPath(s.data, held));
  return (t) => shapes.map((s, i) => `${parts[i * 3]}<path d="${write(s, t)}"${s.paint}/>`).join("") + parts.at(-1);
}
