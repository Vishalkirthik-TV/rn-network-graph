# rn-network-graph

**A lightweight, interactive network graph canvas for React Native — with a React Flow-like feel.**

Built for Expo and bare React Native. Native views and SVG under the hood: no WebView, no web runtime, no native modules of our own.

> **Status: in development.** Milestones 1–4 are in place: the data model, the deterministic force layout engine and the SVG `<NetworkGraph />` renderer. The `example/` Expo app renders a 24-node graph with the component. Touch interactions (pan, zoom, drag, taps), custom nodes and the npm release are still ahead (Milestones 5–7) — nothing is published to npm yet.

## Quick start

```tsx
import { NetworkGraph } from 'rn-network-graph';

const nodes = [
  { id: 'core', label: 'Core', color: '#22D3EE' },
  { id: 'forces', label: 'Forces', color: '#FBBF24' },
  { id: 'render', label: 'Render', color: '#A78BFA' },
];

const edges = [
  { id: 'e1', source: 'core', target: 'forces' },
  {
    id: 'e2',
    source: 'core',
    target: 'render',
    directed: true,
    label: 'draws',
  },
];

<NetworkGraph
  nodes={nodes}
  edges={edges}
  width={350}
  height={420}
  config={{ seed: 1, gravity: 0.01 }}
/>;
```

The default look is a dark Obsidian-style graph: small coloured dots, light labels placed beside their dots, thin translucent edges, and arrowheads for `directed` edges. Invalid nodes and edges are skipped automatically.

### `<NetworkGraph />` props

| Prop             | Type                            | Default                 | Description                                                                                                                                     |
| ---------------- | ------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `nodes`          | `readonly GraphNode[]`          | required                | Nodes to draw. Invalid entries are skipped.                                                                                                     |
| `edges`          | `readonly GraphEdge[]`          | required                | Edges to draw. Invalid entries are skipped.                                                                                                     |
| `width`          | `number`                        | fills the container     | Canvas width in pixels. When omitted, the component fills its container width and measures it with `onLayout`.                                  |
| `height`         | `number`                        | `320` if no style gives one | Canvas height in pixels. When omitted, the component measures its container height.                                                         |
| `config`         | `Partial<ForceConfig>`          | engine defaults         | Force overrides such as `seed`, `gravity`, `linkDistance` or `collisionPadding`.                                                                |
| `animate`        | `boolean`                       | `true`                  | Animates the layout with `requestAnimationFrame` until it settles. Set to `false` to jump straight to the settled layout.                       |
| `showLabels`     | `boolean`                       | `true`                  | Shows node labels beside their dots.                                                                                                            |
| `showEdgeLabels` | `boolean`                       | `true`                  | Shows a pill label on edges that define `label`.                                                                                                |
| `theme`          | `Partial<NetworkGraphTheme>`    | dark theme              | Colour and typography overrides.                                                                                                                |
| `style`          | `StyleProp<ViewStyle>`          | –                       | Extra style for the outer container, e.g. `borderRadius`, borders or flex sizing.                                                               |
| `testID`         | `string`                        | –                       | Test identifier for the container; node dots use `${testID}-node-${id}`.                                                                        |

### Rendering

- **SVG edges** — all lines, arrowheads and edge label pills live in one `react-native-svg` `<Svg>` behind the nodes. Directed edges stop at the target dot and get a filled arrowhead; undirected edges run centre to centre. Very short or degenerate edges are skipped.
- **Native nodes** — each node is a small React Native `View` dot with a `Text` label beside it. Labels flip to the left side of the dot near the right edge so they are not clipped. Dots expose an accessible `"<label> node"` image role; labels are hidden from screen readers to avoid duplicates.
- **Measured or fixed size** — pass `width` / `height` for a fixed canvas, or omit them and let the component measure its container. The simulation is created once the size is known, so the starting spiral is always deterministic.
- **Animation** — the simulation starts at full heat from a seeded golden-angle spiral and cools in 300 ticks (about five seconds at 60 fps with the default config). `animate={false}` settles it synchronously before paint. Changing nodes or edges keeps existing node positions; added or rewired topology reheats the layout, while label, colour and radius updates do not move anything. Changing `config.seed` reheats from the current positions — remount the component (change its `key`) for a fresh seeded starting layout.

### Theme

Pass any subset of `NetworkGraphTheme` as `theme`; omitted or invalid values fall back to the defaults.

| Field               | Default   | Applies to                                    |
| ------------------- | --------- | --------------------------------------------- |
| `background`        | `#0F141C` | Canvas background and edge label pill fill    |
| `node`              | `#7DD3FC` | Dots for nodes without their own `color`      |
| `label`             | `#D7E1EE` | Node label text                               |
| `edge`              | `#7C8DA6` | Edges without their own `color` and arrows    |
| `edgeLabel`         | `#B6C2D2` | Edge label text                               |
| `edgeOpacity`       | `0.36`    | Opacity of edges and arrowheads (0–1)         |
| `edgeWidth`         | `1.25`    | Stroke width of edges, in pixels              |
| `labelFontSize`     | `11`      | Node label font size, in pixels               |
| `edgeLabelFontSize` | `10`      | Edge label font size, in pixels               |

`DEFAULT_NETWORK_GRAPH_THEME` is exported if you want to build on or inspect the defaults.

### Data shapes

```ts
interface GraphNode {
  id: string; // unique, non-empty
  label?: string; // text next to the dot (falls back to id)
  x?: number; // optional starting position; layout decides when omitted
  y?: number;
  radius?: number; // dot radius, falls back to config.nodeRadius (6)
  color?: string; // dot fill, falls back to theme.node
  data?: unknown; // arbitrary developer data
}

interface GraphEdge {
  id: string; // unique, non-empty
  source: string; // id of an existing node
  target: string; // id of a different existing node
  label?: string; // shown in a pill at the edge midpoint
  color?: string; // stroke and arrowhead colour, falls back to theme.edge
  directed?: boolean; // draws an arrowhead pointing at target
}
```

### Validating your data

`<NetworkGraph />` and `ForceSimulation` skip invalid items automatically, but you can check data up front without throwing:

```ts
import { validateGraph } from 'rn-network-graph';

const { valid, issues } = validateGraph(nodes, edges);

if (!valid) {
  // e.g. { code: 'unknown-edge-endpoint', id: 'e3', endpoint: 'target', ... }
  console.warn(issues.map((issue) => issue.message));
}
```

Rules: IDs must be non-empty strings; duplicate node or edge IDs keep the first valid occurrence; edges must reference two existing nodes and cannot be self-loops.

### Laying out a graph

The `<NetworkGraph />` component is a thin React binding around `ForceSimulation`, a pure TypeScript, deterministic, force-directed layout engine. It has no React Native imports and no timers — you drive it with `tick()` and read the computed positions from its nodes:

```ts
import { ForceSimulation } from 'rn-network-graph';

const simulation = new ForceSimulation({
  nodes,
  edges,
  width: 350,
  height: 470,
});

// Advance one frame at a time (for example from requestAnimationFrame),
// or batch ticks and inspect simulation.nodes afterwards.
while (simulation.tick()) {
  // simulation.nodes now holds the updated x / y positions
}

for (const node of simulation.nodes) {
  console.log(node.id, node.x, node.y);
}
```

How it behaves:

- **Deterministic** — the same data, viewport, config and `seed` always produce the same layout. Nodes without `x` / `y` start from a deterministic golden-angle spiral; explicit coordinates are used as starting positions.
- **Caller-driven** — `tick()` advances one tick and returns `true` while the layout still has heat; `tick(n)` advances up to `n` ticks at once. It returns `false` once settled (`alpha` cooled below `alphaMin`).
- **Full force model** — pairwise repulsion, edge springs that pull connected nodes toward `linkDistance`, gravity toward the viewport centre (scaled by node count so spacing stays similar as a graph grows), velocity integration with damping, and collision resolution using node `radius` (or `nodeRadius` when omitted).
- **Incremental data updates** — `simulation.setGraph(nodes, edges)` keeps the positions and velocities of nodes that are still present and returns what changed. Topology changes reheat the simulation; label, colour or data updates do not disturb the layout.
- **Adjustable while running** — pass `config` overrides such as `{ linkDistance: 120, gravity: 0.01 }`, or call `setConfig()`, `setSize()` and `reheat()` later.

Default forces: `repulsion 300`, `linkDistance 100`, `linkStrength 0.08`, `gravity 0.006`, `damping 0.85`, `nodeRadius 6`, `collisionPadding 8`, `alphaDecay 0.0228`, `alphaMin 0.001`, `seed 1`. With defaults, the layout cools in 300 ticks (about 5 seconds at 60 fps). `nodeRadius` matches the small default dot size of `<NetworkGraph />`.

## Try the example

The `example/` folder is an Expo app. The canvas at the top is `<NetworkGraph />` imported from the built package, showing 24 nodes in five colour-coded clusters with 33 edges (four of them directed and labelled).

- **Replay** remounts the graph and restarts the deterministic force layout from its starting spiral; **Next seed** does the same with the next of nine starting arrangements.
- **Animate** toggles between watching the layout cool and settling it instantly.
- **Edge labels** toggles the four edge label pills on and off.
- Below the canvas, the Milestone 2 validator lab runs `validateGraph()` on sample graphs you can tap through.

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

| Module                    | Responsibility                                        |
| ------------------------- | ----------------------------------------------------- |
| Layout (`engine/`)        | Pure TypeScript force simulation and layout maths     |
| Renderer (`renderer/`)    | SVG edges, arrowheads, labels and native node dots    |
| Components & hooks        | `<NetworkGraph />`, container measurement, animation  |
| Interaction (Milestone 5) | Pan, zoom, drag and tap handling                      |
| Public API (`index.ts`)   | Component, simulation, validation and theme exports   |

The force simulation is a standalone TypeScript module with no React Native imports, so it can be tested on its own and swapped for another layout later.

### Stack

TypeScript · React Native · `react-native-svg` (peer dependency) · Jest · Expo

Runtime dependencies: none of our own. `react`, `react-native` and `react-native-svg` are peer dependencies.

## Roadmap

- [x] **Milestone 1** — Project foundation, package exports, peer dependencies, Expo example
- [x] **Milestone 2** — Graph data model, validation, update diffing and unit tests
- [x] **Milestone 3** — Force simulation (repulsion, springs, gravity, damping, cooling, collision)
- [x] **Milestone 4** — SVG rendering (`<NetworkGraph />`: dots, labels, edges, arrowheads, theme, animation)
- [ ] **Milestone 5** — Interactions (pan, zoom, drag, tap)
- [ ] **Milestone 6** — Developer experience (custom nodes, events, presets)
- [ ] **Milestone 7** — Open-source release (docs, CI, npm)

## Development

```bash
npm install        # install library dev dependencies
npm run build      # bundle ESM + CJS + type declarations with tsup
npm test           # unit and component tests (Jest)
npm run typecheck  # TypeScript check
```

Project layout:

```
src/
  components/   → <NetworkGraph /> component
  engine/       → force simulation and layout
  graph/        → data validation, normalisation and update diffing
  hooks/        → React bindings (useForceSimulation)
  renderer/     → SVG edges, geometry helpers and native node views
  gestures/     → pan, zoom and drag handling (planned)
  types.ts      → public data types
  index.ts      → package entry point
example/        → Expo demo app (demoGraph.ts holds the 24-node demo data)
tests/          → unit and component tests (mocks for react-native / react-native-svg)
```

## Contributing

Issues and pull requests are welcome. Good first issues will be labelled once the core is in place.

## License

[MIT](./LICENSE)
