# Changelog

Follows [Keep a Changelog](https://keepachangelog.com) and [Semantic Versioning](https://semver.org).

## [Unreleased]

## [1.0.0] - 2026-12-30

- Initial commit!

### Removed
- 38 duplicate or unused icons; see `MIGRATION.md`.

### Changed
- Every icon redrawn in one style: 2pt stroke, soft corners, shared shapes, solid only where listed in `MIGRATION.md`.

### Added
- Shape slider from soft corners to six-sided facets, set per app and overridable per icon.
- One Svelte component set with size, line weight and an optional two-tone tint.
- `release/icons.json`: each version's art in one file, which TurtleTracer downloads and keeps.
- Icons collected from TurtleTracer, BRI Task Tracker and Informally, with exports for each.
