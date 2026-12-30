// Copyright 2026 Matthew Allen. Licensed under the Modified Apache License, Version 2.0.
// npm run release: version, build, test, commit, tag, push and a draft GitHub release.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8" }).trim();
const show = (cmd, ...args) => execFileSync(cmd, args, { cwd: root, stdio: "inherit" });

/** Files the Unreleased notes under `version`; a version already filed is left alone. */
export function fileNotes(log, version, date, summary) {
  if (log.includes(`## [${version}]`)) return log;
  const head = "## [Unreleased]";
  if (!log.includes(head)) throw new Error(`CHANGELOG.md has no "${head}" heading`);
  const line = summary ? `\n\n- ${summary}` : "";
  return log.replace(head, () => `${head}\n\n## [${version}] - ${date}${line}`);
}

export const notesFor = (log, version) =>
  log.split(/^(?=## \[)/m).find((s) => s.startsWith(`## [${version}]`))?.replace(/^.*\n/, "").trim() ||
  "- Bug fixes and improvements";

async function main() {
  const file = (name) => path.join(root, name);
  const current = JSON.parse(fs.readFileSync(file("package.json"))).version;
  console.log(`MattsIcons Release Process\n==========================\n\nCurrent version: ${current}`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const version = (await rl.question(`Enter new version (Enter keeps ${current}): `)).trim() || current;
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Version must be in format X.Y.Z");
    const tag = `v${version}`;
    if (run("git", "branch", "--show-current") !== "main") throw new Error("Switch to main first");
    run("gh", "auth", "status");
    // installed apps check the file behind a tag, so a tag is never moved or reused
    if (run("git", "tag", "--list", tag) || run("git", "ls-remote", "--tags", "origin", tag))
      throw new Error(`Tag ${tag} already exists`);
    const summary = (await rl.question("Enter changelog summary (optional): ")).trim();

    show("npm", "version", version, "--no-git-tag-version", "--allow-same-version");
    show("npm", "run", "build");
    show("npm", "test");
    const date = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
    const log = fileNotes(fs.readFileSync(file("CHANGELOG.md"), "utf8"), version, date, summary);
    fs.writeFileSync(file("CHANGELOG.md"), log);

    console.log("\nThis goes into the release commit:");
    show("git", "status", "--short");
    if (!/^y/i.test(await rl.question(`Commit, tag and push ${tag}? (y/N): `))) {
      console.log("Release cancelled; the changes are left uncommitted");
      return;
    }
    show("git", "add", "-A");
    if (run("git", "status", "--porcelain")) show("git", "commit", "-m", `Release ${tag}`);
    show("git", "tag", "-a", tag, "-m", `Release ${version}`);
    try {
      show("git", "push", "--atomic", "origin", "main", tag);
    } catch (error) {
      run("git", "tag", "-d", tag); // so that running this again works
      throw error;
    }

    try {
      execFileSync(
        "gh",
        ["release", "create", tag, "--draft", "--verify-tag", "--title", `MattsIcons ${version}`, "--notes-file", "-"],
        { cwd: root, input: notesFor(log, version), stdio: ["pipe", "inherit", "inherit"] },
      );
    } catch {
      console.log(`\n${tag} is pushed, but the draft failed: create the release on GitHub from that tag.`);
    }
    console.log(`\nRelease complete. Publish the draft on GitHub when the notes look right.
To move TurtleTracer to ${tag}:
  cp dist/turtletracer/{release,names}.ts ../TurtleTracer/src/lib/components/icons/
  (cd ../TurtleTracer && npx prettier --write src/lib/components/icons)`);
  } catch (error) {
    console.error("Release failed:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
