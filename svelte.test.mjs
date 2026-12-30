import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "svelte/compiler";
import { render } from "svelte/server";
import { component, wrapper, parse, findSvgs } from "./build.mjs";
import { facet } from "./facet.mjs";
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
    emit("FolderIcon.svelte", wrapper("folder", { className: "size-6", strokeWidth: 2 }));
    const load = async (file) => import(pathToFileURL(path.join(dir, file)));
    const Folder = (await load("base/FolderIcon.svelte.js")).default, Turtle = (await load("FolderIcon.svelte.js")).default;
    const { setIconShape } = await load("base/shape.js");
    const html = (C, props = {}) => render(C, { props }).body.replace(/<!--.*?-->/g, "");

    const soft = html(Folder);
    assert.match(soft, /aria-hidden="true"/);
    assert.match(soft, /stroke-width="2"/);
    assert.match(soft, /--icon-tint,none/);
    setIconShape(1);
    assert.notEqual(html(Folder), soft);
    assert.equal(html(Folder, { shape: 0 }), soft);
    assert.match(html(Turtle), /class="size-6"/);
    assert.match(html(Turtle, { class: "size-4", strokeWidth: 3 }), /(?=.*class="size-4")(?=.*stroke-width="3")/s);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
