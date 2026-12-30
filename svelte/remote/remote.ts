// Downloads the icon art of one release, keeps it, and downloads again only when the version in code changes.
import { writable } from "svelte/store";
import { ICONS_SHA256, ICONS_URL, ICONS_VERSION } from "./release";

type Art = Record<string, Record<string, unknown>>;
const KEY = "mattsicons";

/** Which icon the component being created should show. */
export const next: { name: string; defaults: Record<string, unknown> } = {
  name: "",
  defaults: {},
};

function saved(): { version?: string; icons?: Art } {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export const art = writable<Art>(saved().icons ?? {});

const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

async function download(url: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // the art is put into the page as markup, so only the exact released file is accepted
  if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== ICONS_SHA256)
    throw new Error("the file does not match the release");
  const text = new TextDecoder().decode(bytes);
  art.set(JSON.parse(text).icons);
  localStorage.setItem(KEY, text);
}

/**
 * Call once at startup. `installed` is where a copy of the release may already be on this
 * computer, which is tried first. Older saved art stays on screen if nothing works.
 */
export async function loadIcons(installed?: string): Promise<void> {
  if (saved().version === ICONS_VERSION) return;
  for (const url of installed ? [installed, ICONS_URL] : [ICONS_URL]) {
    try {
      return await download(url);
    } catch (error) {
      console.warn(`Icons ${ICONS_VERSION} not loaded from ${url}:`, error);
    }
  }
  globalThis.addEventListener("online", () => void loadIcons(installed), {
    once: true,
  });
}
