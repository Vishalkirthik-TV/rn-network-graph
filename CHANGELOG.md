# Changelog

All notable changes to `rn-network-graph` are documented here. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the
project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.2]

Documentation-only patch: no runtime changes.

### Changed

- Refreshed the README published to npm: removed the outdated `0.1.0`
  release-status line so the page opens straight from the CI badge and
  tagline to the demo screenshot.
- Synced the `package-lock.json` root version with `package.json`.

## [0.1.1]

Documentation-only patch: no runtime changes.

### Fixed

- The README shipped with `0.1.0` was packed before the release, so the npm
  package page still described the project as pre-release. It now documents
  the full released feature set, the presets, `renderNode`, interaction
  events and `viewportMode`, and includes a demo screenshot.

## [0.1.0]

First public release. Highlights:

### Added

- `<NetworkGraph />` component: SVG edges, arrowheads, edge label pills, native
  node dots and labels, automatic container measurement, and a dark default
  theme.
- `ForceSimulation` engine: deterministic force-directed layout with pairwise
  repulsion, edge springs, gravity, damping, cooling and collision resolution.
  Pure TypeScript with no React Native imports and no timers; driven by
  `tick()`.
- Incremental updates through `setGraph()` with `GraphChanges` reporting, plus
  node pinning (`pinNode`, `unpinNode`, `isPinned`).
- Graph data model and validation: `validateGraph()`, `GraphIssue` reporting,
  duplicate/invalid entry handling, and never mutating inputs.
- Touch interactions built on React Native's responder system: background pan,
  pinch zoom around the midpoint, node dragging with pinning, and tap callbacks
  for nodes, edges and background. `panEnabled`, `zoomEnabled`, `dragEnabled`,
  `minZoom` and `maxZoom` are configurable.
- Developer experience: force presets (`balanced`, `compact`, `clustered`,
  `spread`), theme presets (`dark`, `light`, `midnight`), custom node rendering
  via `renderNode`, and `onNodeLongPress` / `onNodeDragStart` / `onNodeDrag` /
  `onNodeDragEnd` events.
- Performance work: batched SVG edge paths, memoised node views, spatial-hash
  collision resolution, animation-frame coalescing of gesture and layout
  updates, and an opt-in `viewportMode="transform"` that moves the node layer
  with one rasterised native transform.
- Expo example app and a Jest test suite covering the engine, validation,
  renderer, gestures and component.
