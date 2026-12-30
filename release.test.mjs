import test from "node:test";
import assert from "node:assert/strict";
import { fileNotes, notesFor } from "./release.mjs";

const log = "# Changelog\n\n## [Unreleased]\n\n### Added\n- A thing.\n\n## [0.9.0] - 2026-01-01\n\n- Old.\n";

test("unreleased notes are filed under the new version", () => {
  const filed = fileNotes(log, "1.0.0", "2026-12-30", "Costs $& more");
  assert.match(filed, /## \[Unreleased\]\n\n## \[1\.0\.0\] - 2026-12-30\n\n- Costs \$& more\n\n### Added/);
  assert.equal(notesFor(filed, "1.0.0"), "- Costs $& more\n\n### Added\n- A thing.");
  assert.equal(fileNotes(filed, "1.0.0", "2026-12-31", "again"), filed);
});

test("a version with no notes still gets a line", () => {
  assert.equal(notesFor(fileNotes("## [Unreleased]\n", "1.0.1", "2026-12-30", ""), "1.0.1"), "- Bug fixes and improvements");
});
