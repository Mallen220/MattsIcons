import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "svelte/compiler";
import { render } from "svelte/server";
import sharp from "sharp";
import { component, hoist, parse, findSvgs, bundle } from "./build.mjs";
import { facet } from "./facet.mjs";
import { groupsOf, readmeFiles } from "./readme.mjs";
import { blend } from "./svelte/shape.js";

const icon = (name) => parse(fs.readFileSync(findSvgs("icons").get(name), "utf8"), name);
const numbers = (s) => [...s.matchAll(/ d="([^"]*)"/g)].flatMap((m) => m[1].match(/-?[\d.]+/g).map(Number));

test("blending the two ends matches the slider for every icon", () => {
  for (const name of findSvgs("icons").keys()) {
    const at = facet(icon(name).body), [a, b] = [numbers(blend(at(0), at(1), 0.25)), numbers(at(0.25))];
    assert.equal(a.length, b.length, name);
    assert.ok(a.every((n, i) => Math.abs(n - b[i]) < 0.003), name);
  }
});

test("components render with the app's shape, and a single icon can override it", async () => {
  // compiled beside node_modules so that the output can import svelte
  const dir = fs.mkdtempSync(path.resolve("node_modules/.icons-"));
  try {
    const emit = (file, source) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      const { js } = compile(source, { generate: "server", filename: file });
      fs.writeFileSync(path.join(dir, `${file}.js`), js.code.replace(/\.svelte(["'])/g, ".svelte.js$1"));
    };
    emit("base/Icon.svelte", fs.readFileSync("svelte/Icon.svelte", "utf8"));
    fs.copyFileSync("svelte/shape.js", path.join(dir, "base/shape.js"));
    emit("base/FolderIcon.svelte", component(icon("folder")));
    const load = async (file) => import(pathToFileURL(path.join(dir, file)));
    const Folder = (await load("base/FolderIcon.svelte.js")).default;
    const { setIconShape } = await load("base/shape.js");
    const html = (C, props = {}) => render(C, { props }).body.replace(/<!--.*?-->/g, "");

    const soft = html(Folder);
    assert.match(soft, /aria-hidden="true"/);
    assert.match(soft, /stroke-width="2"/);
    assert.match(soft, /--icon-tint,none/);
    setIconShape(1);
    assert.notEqual(html(Folder), soft);
    assert.equal(html(Folder, { shape: 0 }), soft);
    assert.match(html(Folder, { class: "size-4", strokeWidth: 3 }), /(?=.*class="size-4")(?=.*stroke-width="3")/s);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("moving paint onto the <svg> changes no pixel", async () => {
  const outline = { fill: "none", stroke: "currentColor", "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-width": "2" };
  const manifest = JSON.parse(fs.readFileSync("manifest.json"));
  const pixels = (paint, body) => {
    const attrs = Object.entries(paint).map(([k, v]) => `${k}="${v}"`).join(" ");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" ${attrs}>${body}</svg>`;
    return sharp(Buffer.from(svg.replaceAll("currentColor", "#000"))).ensureAlpha().extractChannel(3).raw().toBuffer();
  };
  for (const name of findSvgs("icons").keys()) {
    if (manifest[name].brand) continue;
    const { paint, body } = icon(name);
    const [a, b] = await Promise.all([pixels(paint, body), pixels({ ...paint, ...outline }, hoist(body, paint))]);
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 40), name);
  }
});

test("the committed release file is the art in icons/", () => {
  const manifest = JSON.parse(fs.readFileSync("manifest.json")), { version } = JSON.parse(fs.readFileSync("package.json"));
  const built = bundle(manifest, version, findSvgs("icons"), findSvgs("reference"));
  assert.equal(fs.readFileSync("release/icons.json", "utf8"), built, "run npm run build");
});

test("the README's pictures and names match the release", () => {
  const release = fs.readFileSync("release/icons.json", "utf8"), readme = fs.readFileSync("README.md", "utf8");
  const files = readmeFiles(release, groupsOf(findSvgs("icons"), path.resolve("icons")), readme);
  for (const [file, content] of Object.entries(files)) assert.equal(fs.readFileSync(file, "utf8"), content, `${file}: run npm run build`);
  for (const [, link] of readme.matchAll(/(?:src|srcset|href)="(?!https?:|#)([^"]+)"/g)) assert.ok(fs.existsSync(link), `missing ${link}`);
});
