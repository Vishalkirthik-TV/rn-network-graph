# rn-network-graph

**A lightweight, interactive network graph canvas for React Native — with a React Flow-like feel.**

Built for Expo and bare React Native. Native views and SVG under the hood: no WebView, no web runtime, no native modules of our own.

> **Status: early development.** The foundation and graph data model are in place (Milestones 1–2) and the `example/` app runs a static preview. The component API below is the target design — nothing is published to npm yet.

## The idea

You bring the data. The library handles layout, rendering and interaction.

```tsx
import { NetworkGraph } from 'rn-network-graph';

const nodes = [
  { id: 'layout', label: 'Layout' },
  { id: 'renderer', label: 'Render' },
  { id: 'engine', label: 'Core' },
];

const edges = [
  { id: 'layout-renderer', source: 'layout', target: 'renderer' },
  { id: 'layout-engine', source: 'layout', target: 'engine' },
  { id: 'renderer-engine', source: 'renderer', target: 'engine' },
];

<NetworkGraph
  nodes={nodes}
  edges={edges}
  onNodePress={(node) => console.log(node)}
/>;
```

Planned capabilities:

- **Force-directed layout** in pure TypeScript, deterministic by default (same input, same seed, same picture).
- **Optional layouts** — pin nodes where you want them, or plug in your own layout function.
- **Touch interactions** — tap nodes and edges, drag nodes, pan the canvas, pinch to zoom.
- **Custom nodes** — render your own React Native views (images, badges, icons) inside a node.
- **Directed and undirected edges** — SVG curves, arrowheads and labels.
- **Styling and presets** — sensible defaults, configurable forces, colours and dimensions.

### Validating your data

Invalid nodes and edges are skipped automatically, but you can check data up front without throwing:

```ts
import { validateGraph } from 'rn-network-graph';

const { valid, issues } = validateGraph(nodes, edges);

if (!valid) {
  // e.g. { code: 'unknown-edge-endpoint', id: 'e3', endpoint: 'target', ... }
  console.warn(issues.map((issue) => issue.message));
}
```

Rules: IDs must be non-empty strings; duplicate node or edge IDs keep the first valid occurrence; edges must reference two existing nodes and cannot be self-loops.

## Try the example

The `example/` folder is an Expo app. It shows the Milestone 1 static five-node preview, plus a Milestone 2 validator lab that imports the built package and runs `validateGraph()` on sample graphs you can tap through.

```bash
git clone https://github.com/Vishalkirthik-TV/rn-network-graph.git
cd rn-network-graph

# build the library
npm install
npm run build

# run the Expo app
cd example
npm install
npm start
```

Scan the QR code with **Expo Go**, or press `a` for Android / `i` for iOS.

## How it is put together

| Module      | Responsibility                                     |
| ----------- | -------------------------------------------------- |
| Layout      | Pure TypeScript force simulation and layout maths  |
| Interaction | Pan, zoom, drag and tap handling                   |
| Renderer    | SVG edges and React Native node views              |
| Public API  | `<NetworkGraph />` props, events and customisation |

The force simulation is a standalone TypeScript module with no React Native imports, so it can be tested on its own and swapped for another layout later.

### Stack

TypeScript · React Native · `react-native-svg` (peer dependency) · Jest · Expo

Runtime dependencies: none of our own. `react`, `react-native` and `react-native-svg` are peer dependencies.

## Roadmap

- [x] **Milestone 1** — Project foundation, package exports, peer dependencies, Expo example
- [x] **Milestone 2** — Graph data model, validation, update diffing and unit tests
- [ ] **Milestone 3** — Force simulation
- [ ] **Milestone 4** — SVG rendering
- [ ] **Milestone 5** — Interactions
- [ ] **Milestone 6** — Developer experience (custom nodes, events, presets)
- [ ] **Milestone 7** — Open-source release (docs, CI, npm)

## Development

```bash
npm install        # install library dev dependencies
npm run build      # bundle ESM + CJS + type declarations with tsup
npm test           # unit tests (Jest)
npm run typecheck  # TypeScript check
```

Project layout:

```
src/
  components/   → public React component (planned)
  engine/       → force simulation and layout (planned)
  graph/        → data validation, normalisation and update diffing
  renderer/     → SVG edges and node rendering (planned)
  gestures/     → pan, zoom and drag handling (planned)
  hooks/        → React bindings (planned)
  utils/        → geometry helpers (planned)
  types.ts      → public data types
  index.ts      → package entry point
example/        → Expo demo app
tests/          → unit tests
```

## Contributing

Issues and pull requests are welcome. Good first issues will be labelled once the core is in place.

## License

[MIT](./LICENSE)
