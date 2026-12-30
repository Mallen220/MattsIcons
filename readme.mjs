// Copyright 2026 Matthew Allen. Licensed under the Modified Apache License, Version 2.0.
// Draws the README's pictures and icon list from the release file, so they cannot go stale.
import path from "node:path";
import { blend } from "./svelte/shape.js";

const THEMES = { light: { ink: "#1f2328", muted: "#656d76" }, dark: { ink: "#e6edf3", muted: "#8b949e" } };
const ACCENT = "#007aff";

const attrs = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join("");
const icon = ({ viewBox, paint }, body, x, y, size, width = 2, extra = "") =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${viewBox}"${attrs(paint)} stroke-width="${width}"${extra}>${body}</svg>`;
const text = (x, y, words, fill, size = 13, anchor = "middle") =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" text-anchor="${anchor}">${words}</text>`;
const sheet = (width, height, ink, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" color="${ink}" font-family="-apple-system, Segoe UI, Helvetica, Arial, sans-serif">${content}</svg>\n`;

// the same outlines as the soft drawing, moving to the faceted one and back
const morph = (soft, hard) => {
  const ends = [...hard.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);
  let i = 0;
  return soft.replace(/<path\b([^>]*?) d="([^"]*)"([^>]*?)\/>/g, (_, before, d, after) =>
    `<path${before} d="${d}"${after}><animate attributeName="d" dur="6s" repeatCount="indefinite" keyTimes="0;0.2;0.5;0.7;1" values="${d};${d};${ends[i]};${ends[i++]};${d}"/></path>`);
};

function hero(icons, { ink }) {
  const names = ["folder", "bell", "settings", "shield-check", "user", "map-pin", "clock", "search", "circle-check", "cloud-arrow-up"];
  const at = (i) => [24 + (i % 5) * 92, 16 + Math.floor(i / 5) * 84];
  const row = (body) => names.map((name, i) => icon(icons[name], body(icons[name]), ...at(i), 52, 1.75)).join("");
  return sheet(472, 168, ink,
    // people who ask for less motion get the still drawings
    `<style>.still{display:none}@media (prefers-reduced-motion:reduce){.moving{display:none}.still{display:inline}}</style>` +
    `<g class="moving">${row((i) => morph(i.soft, i.hard))}</g><g class="still">${row((i) => i.soft)}</g>`);
}

function shapes(icons, { ink }) {
  const names = ["folder", "settings", "bell", "user", "map-pin", "search"];
  const steps = [[0, "0 · soft"], [0.25, "0.25"], [0.5, "0.5"], [1, "1 · faceted"]];
  return sheet(640, 296, ink, steps.map(([t, label], row) => {
    const y = 20 + row * 70;
    return text(24, y + 28, label, ink, 15, "start") +
      names.map((name, i) => icon(icons[name], blend(icons[name].soft, icons[name].hard, t), 144 + i * 86, y, 46, 1.75)).join("");
  }).join(""));
}

function custom(icons, { ink, muted }) {
  const folder = icons.folder;
  const columns = [
    ["line weight 1", 1],
    ["line weight 1.5", 1.5],
    ["line weight 2", 2],
    ["colour", 2, ACCENT],
  ];
  return sheet(640, 100, ink, columns.map(([label, weight, color = ink], i) =>
    `<g color="${color}">${icon(folder, folder.soft, 56 + i * 160, 16, 48, weight)}</g>` + text(80 + i * 160, 90, label, muted)).join(""));
}

function gallery(icons, groups, { ink, muted }) {
  const columns = 18, cell = 44;
  let y = 0, content = "";
  for (const [group, names] of groups) {
    content += text(8, y + 24, group.replace(/-/g, " "), muted, 14, "start");
    y += 36;
    names.forEach((name, i) => (content += icon(icons[name], icons[name].soft, 10 + (i % columns) * cell, y + Math.floor(i / columns) * cell, 24)));
    y += Math.ceil(names.length / columns) * cell;
  }
  return sheet(columns * cell, y, ink, content);
}

/** Folder name to the icon names drawn in it, from the drawings found under icons/. */
export function groupsOf(drawings, iconsDir) {
  const groups = {};
  for (const [name, file] of drawings) (groups[path.relative(iconsDir, path.dirname(file))] ??= []).push(name);
  return Object.entries(groups).sort().map(([group, names]) => [group, names.sort()]);
}

/** The files the README is made of: `{ path: contents }`. */
export function readmeFiles(release, groups, readme) {
  const { icons } = JSON.parse(release);
  const files = {};
  for (const [theme, colors] of Object.entries(THEMES)) {
    files[`docs/hero-${theme}.svg`] = hero(icons, colors);
    files[`docs/shapes-${theme}.svg`] = shapes(icons, colors);
    files[`docs/custom-${theme}.svg`] = custom(icons, colors);
    files[`docs/gallery-${theme}.svg`] = gallery(icons, groups, colors);
  }
  const list = groups.map(([group, names]) =>
    `**[${group}](icons/${group})** · ${names.map((n) => `\`${n}\``).join(" ")}`).join("\n\n");
  files["README.md"] = readme
    .replace(/badge\/icons-\d+/, `badge/icons-${Object.keys(icons).length}`)
    .replace(/(<!-- ICON_NAMES_START -->)[\s\S]*?(<!-- ICON_NAMES_END -->)/, (_, start, end) => `${start}\n\n${list}\n\n${end}`);
  return files;
}
