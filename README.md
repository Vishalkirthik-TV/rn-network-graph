# rn-network-graph

[![CI](https://github.com/Vishalkirthik-TV/rn-network-graph/actions/workflows/ci.yml/badge.svg)](https://github.com/Vishalkirthik-TV/rn-network-graph/actions/workflows/ci.yml)

**A lightweight, interactive network graph canvas for React Native — with a React Flow-like feel.**

Built for Expo and bare React Native. Native views and SVG under the hood: no WebView, no web runtime, no native modules of our own.

> **Status: `0.1.0` released.** Milestones 1–7 are done: data model, deterministic force engine, SVG renderer, interactions, developer experience (force/theme presets, `renderNode`, long-press and drag lifecycle events), CI and the first npm publish. The `example/` Expo app demos everything.

![The example app: a 24-node network graph on Android](https://raw.githubusercontent.com/Vishalkirthik-TV/rn-network-graph/main/docs/demo.png)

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
  onNodePress={(node) => console.log('node', node.id)}
  onEdgePress={(edge) => console.log('edge', edge.id)}
/>;
```

The default look is a dark Obsidian-style graph: small coloured dots, light labels placed beside their dots, thin translucent edges, and arrowheads for `directed` edges. Invalid nodes and edges are skipped automatically. Touch interactions — pan, pinch zoom, node dragging and tap callbacks — work out of the box with no extra dependencies.

### `<NetworkGraph />` props

| Prop             | Type                            | Default                 | Description                                                                                                                                     |
| ---------------- | ------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `nodes`          | `readonly GraphNode[]`          | required                | Nodes to draw. Invalid entries are skipped.                                                                                                     |
| `edges`          | `readonly GraphEdge[]`          | required                | Edges to draw. Invalid entries are skipped.                                                                                                     |
| `width`          | `number`                        | fills the container     | Canvas width in pixels. When omitted, the component fills its container width and measures it with `onLayout`.                                  |
| `height`         | `number`                        | `320` if no style gives one | Canvas height in pixels. When omitted, the component measures its container height.                                                         |
| `config`         | `Partial<ForceConfig>`          | engine defaults         | Force overrides such as `seed`, `gravity`, `linkDistance` or `collisionPadding`. Applied on top of `preset`.                                             |
| `preset`         | `ForcePresetName`               | `'balanced'`            | Named force preset: `'balanced'`, `'compact'`, `'clustered'` or `'spread'`. `config` fields override it.                                          |
| `animate`        | `boolean`                       | `true`                  | Animates the layout with `requestAnimationFrame` until it settles. Set to `false` to jump straight to the settled layout.                       |
| `showLabels`     | `boolean`                       | `true`                  | Shows node labels beside their dots.                                                                                                            |
| `showEdgeLabels` | `boolean`                       | `true`                  | Shows a pill label on edges that define `label`.                                                                                                |
| `renderNode`     | `RenderNode`                    | –                       | `(node, info) => ReactNode`. Replaces the default dot with custom content inside a `2 * radius` square; `info` has screen-space `x`, `y`, `radius`, `scale` and `pinned`. |
| `onNodePress`    | `(node: GraphNode) => void`     | –                       | Called when a node is tapped without dragging. Receives the validated node, including `data`.                                                    |
| `onEdgePress`    | `(edge: GraphEdge) => void`     | –                       | Called when an edge (line, arrowhead area or label pill) is tapped.                                                                             |
| `onBackgroundPress` | `() => void`                 | –                       | Called when empty canvas background is tapped.                                                                                                  |
| `onNodeLongPress` | `(node: GraphNode) => void`    | –                       | Called when a node is held still for about half a second. The later release no longer counts as a tap.                                           |
| `onNodeDragStart` | `(node: GraphNode, position: GraphPoint) => void` | –      | Called once when a drag begins, with the node's position in graph coordinates.                                                                  |
| `onNodeDrag`     | `(node: GraphNode, position: GraphPoint) => void` | –      | Called as a dragged node moves, with its position in graph coordinates.                                                                         |
| `onNodeDragEnd`  | `(node: GraphNode, position: GraphPoint) => void` | –      | Called when a drag ends (release, termination or a second finger), with the final position.                                                     |
| `onViewportChange` | `(viewport: GraphViewport) => void` | –               | Called whenever panning or pinching changes the viewport (`{ x, y, scale }`).                                                                    |
| `viewportMode`   | `'project' \| 'transform'`       | `'project'`             | How pan/zoom is applied. `'transform'` moves the node layer with one native transform so it can skip re-rendering while gesturing (experimental). |
| `panEnabled`     | `boolean`                       | `true`                  | Allows one-finger panning on the background and two-finger panning while pinching.                                                              |
| `zoomEnabled`    | `boolean`                       | `true`                  | Allows pinch-to-zoom.                                                                                                                           |
| `dragEnabled`    | `boolean`                       | `true`                  | Allows dragging nodes to move and pin them.                                                                                                     |
| `minZoom`        | `number`                        | `0.5`                   | Minimum pinch zoom scale. Invalid values fall back to the default; if `minZoom` exceeds `maxZoom` they are swapped.                            |
| `maxZoom`        | `number`                        | `2.5`                   | Maximum pinch zoom scale.                                                                                                                       |
| `theme`          | `NetworkGraphThemeInput`        | `'dark'`                | A theme preset name (`'dark'`, `'light'`, `'midnight'`) or partial `NetworkGraphTheme` overrides.                                                |
| `style`          | `StyleProp<ViewStyle>`          | –                       | Extra style for the outer container, e.g. `borderRadius`, borders or flex sizing.                                                               |
| `testID`         | `string`                        | –                       | Test identifier for the container. Node dots use `${testID}-node-${id}` and the touch surface uses `${testID}-surface`.                         |

### Rendering

- **SVG edges** — all lines, arrowheads and edge label pills live in one `react-native-svg` `<Svg>` behind the nodes. Directed edges stop at the target dot and get a filled arrowhead; undirected edges run centre to centre. Very short or degenerate edges are skipped.
- **Native nodes** — each node is a small React Native `View` dot with a `Text` label beside it, or your own content from `renderNode`. Labels flip to the left side of the dot near the right edge so they are not clipped. Dots expose an accessible `"<label> node"` image role (or button role when `onNodePress` is set); labels are hidden from screen readers to avoid duplicates.
- **Measured or fixed size** — pass `width` / `height` for a fixed canvas, or omit them and let the component measure its container. The simulation is created once the size is known, so the starting spiral is always deterministic.
- **Animation** — the simulation starts at full heat from a seeded golden-angle spiral and cools in 300 ticks (about five seconds at 60 fps with the default config). `animate={false}` settles it synchronously before paint. Changing nodes or edges keeps existing node positions; added or rewired topology reheats the layout, while label, colour and radius updates do not move anything. Changing `config.seed` reheats from the current positions — remount the component (change its `key`) for a fresh seeded starting layout.
- **Viewport** — panning and zooming apply a viewport transform to both layers: edge lines, arrowheads, arrow gaps, label pills, dots, dot radii, node labels and text sizes all scale together, so the graph looks the same at any zoom. The simulation always works in graph coordinates, so the layout is never disturbed by the camera.

### Interactions

Every `<NetworkGraph />` is interactive out of the box, using only React Native's built-in responder system — no gesture-handler library:

| Gesture | What happens |
| --- | --- |
| One finger on the background | Pans the canvas. Panning changes only the viewport (`screen = graph * scale + offset`), never the layout. |
| Two fingers | Pinch to zoom around the midpoint between the fingers, clamped to `minZoom`–`maxZoom` (0.5×–2.5× by default), and pan with the midpoint at the same time. Lifting one finger continues as a pan with the other; a pinch never counts as a tap. |
| One finger on a node | Tap to call `onNodePress(node)`, hold for about half a second to call `onNodeLongPress(node)`, or drag to move the node. A dragged node stays pinned where you drop it while its neighbours settle around it. |
| One finger on an edge | Tap to call `onEdgePress(edge)`. The touch target covers the drawn line (trimmed at the target for directed edges) and the label pill when edge labels are shown. |
| One finger on empty space | Tap to call `onBackgroundPress()`. |

- **Hit testing** — nodes win over edges. Every dot gets a generous touch target of at least 18 px in radius (or the scaled dot radius plus 6 px for larger dots) so small dots stay easy to tap on a phone; edges accept touches within 10 px of the line or label pill. Hit testing uses the current viewport, so taps stay accurate while panned or zoomed.
- **Tap slop** — a touch only becomes a pan or drag after the finger moves 8 px; anything shorter still counts as a tap. Finger jitter never fires both a tap and a pan, and moving cancels a pending long press.
- **Dragging and pins** — dragging updates the node's pinned position in graph coordinates, so the dot tracks your finger one-to-one at any zoom. Dropping leaves the node pinned and tapping it still fires `onNodePress`. With `animate` on, neighbours follow along live; with `animate={false}` they stay still during the drag and settle synchronously when you let go. `onNodeDragStart`, `onNodeDrag` and `onNodeDragEnd` report the lifecycle with graph-coordinate positions (a second finger or a responder termination ends the drag exactly once).
- **Callbacks** — `onNodePress` receives the validated `GraphNode` (including your `data`), `onEdgePress` receives the `GraphEdge`, and `onBackgroundPress` takes no arguments. They fire on release, never after a drag, long press or pinch. When `panEnabled` is `false`, a pinch still zooms around the midpoint where the pinch started; when `zoomEnabled` is `false`, two fingers pan without changing the scale. If every gesture is disabled and no press callback is passed, no touch surface is rendered.
- **Viewport and resetting** — observe the camera with `onViewportChange` (`GraphViewport` = `{ x, y, scale }`; `DEFAULT_MIN_ZOOM` and `DEFAULT_MAX_ZOOM` are exported too). The component owns the viewport and pins, so to reset them (and restart the layout) remount it by changing its `key`.
- **Accessibility** — when `onNodePress` is provided, each dot becomes an accessible button with an activate action that calls `onNodePress`, so screen-reader users can open nodes without aiming at the canvas.

### Theme

Pass a preset name or any subset of `NetworkGraphTheme` as `theme`; omitted or invalid values fall back to the defaults.

```tsx
<NetworkGraph nodes={nodes} edges={edges} theme="light" />
<NetworkGraph
  nodes={nodes}
  edges={edges}
  theme={{ ...THEME_PRESETS.light, node: '#0EA5E9' }}
/>
```

Presets: `'dark'` (default), `'light'` and `'midnight'`, exported as `THEME_PRESETS` alongside `DEFAULT_NETWORK_GRAPH_THEME`.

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

### Custom nodes

Use `renderNode` to draw anything you like inside each node's hit box. It receives the validated `GraphNode` and screen-space info `{ x, y, radius, scale, pinned }`:

```tsx
<NetworkGraph
  nodes={people}
  edges={friendships}
  renderNode={(node, { radius, pinned }) => (
    <View
      style={{
        width: radius * 2,
        height: radius * 2,
        borderRadius: radius,
        borderWidth: pinned ? 2.5 : 1.5,
        borderColor: pinned ? '#F472B6' : '#7DD3FC',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Image source={{ uri: (node.data as Person).avatar }} />
    </View>
  )}
/>
```

The returned content is placed in a square of side `2 * radius` centred on the node, so `radius` (or the node's own `radius`) also defines its collision clearance and touch target. The default label is still drawn beside the node unless `showLabels` is `false`. Wrap `renderNode` in `useCallback` if your parent re-renders often, so memoised nodes keep skipping work.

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
- **Pinning nodes** — `simulation.pinNode(id, x?, y?)` holds a node where it is (or moves it to finite `x` / `y` first) and freezes it: pinned nodes skip forces, integration and collision displacement, while free nodes still collide against them. `simulation.unpinNode(id)` releases a node and `simulation.isPinned(id)` checks it. Pins survive `setGraph` for nodes that remain and are dropped for removed nodes.
- **Adjustable while running** — pass `config` overrides such as `{ linkDistance: 120, gravity: 0.01 }`, or call `setConfig()`, `setSize()` and `reheat()` later.

Default forces: `repulsion 300`, `linkDistance 100`, `linkStrength 0.08`, `gravity 0.006`, `damping 0.85`, `nodeRadius 6`, `collisionPadding 8`, `alphaDecay 0.0228`, `alphaMin 0.001`, `seed 1`. With defaults, the layout cools in 300 ticks (about 5 seconds at 60 fps). `nodeRadius` matches the small default dot size of `<NetworkGraph />`.

Named force presets are exported as `FORCE_PRESETS`: `'balanced'` (the defaults), `'compact'`, `'clustered'` and `'spread'`. Pass `preset="spread"` to `<NetworkGraph />` / `ForceSimulation`, or `preset` plus `config` overrides to tune one field on top of a preset.

## Try the example

The `example/` folder is an Expo app. The canvas at the top is `<NetworkGraph />` imported from the built package, showing 24 nodes in five colour-coded clusters with 33 edges (four of them directed and labelled).

- **Drag, pan, pinch, tap** — drag any node to move and pin it, drag the background to pan, pinch with two fingers to zoom around them, and tap a node, an edge or empty space to see the callback readout update next to a live zoom percentage.
- **Replay** remounts the graph: it restarts the deterministic layout from its starting spiral, resets the viewport to 100% and releases every pinned node; **Next seed** does the same with the next of nine starting arrangements.
- **Animate** toggles between watching the layout cool and settling it instantly. With animation off, dropping a node settles its neighbours immediately instead of waiting for a replay.
- **Edge labels** toggles the four edge label pills on and off; edge hit targets follow the toggle.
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

| Module                      | Responsibility                                                     |
| --------------------------- | ------------------------------------------------------------------ |
| Layout (`engine/`)          | Pure TypeScript force simulation and layout maths                  |
| Renderer (`renderer/`)      | SVG edges, arrowheads, labels and native node dots                 |
| Interaction (`gestures/`)   | Viewport transforms, hit testing and the touch state machine       |
| Components & hooks          | `<NetworkGraph />`, container measurement, animation               |
| Public API (`index.ts`)     | Component, simulation, validation, theme and zoom-range exports    |

The force simulation is a standalone TypeScript module with no React Native imports, so it can be tested on its own and swapped for another layout later.

### Stack

TypeScript · React Native · `react-native-svg` (peer dependency) · Jest · Expo

Runtime dependencies: none of our own. `react`, `react-native` and `react-native-svg` are peer dependencies.

### Performance

The renderer and interaction layer are tuned so that graphs of a few hundred nodes stay responsive on phones:

- **Batched SVG edges** — all edge lines that share a colour are merged into one `<Path>`, and arrowheads into another. With the default theme the whole edge layer is two SVG elements no matter how many edges there are. Edge label pills are drawn on top.
- **Memoised node views** — each dot and label is memoised on its projected screen position, and moving nodes only update a `transform` (no layout pass). While dragging one node, unchanged nodes skip re-rendering.
- **Frame-coalesced interactions** — pan and pinch updates are committed at most once per animation frame, and live drag ticks render through the same frame as the gesture update. Several touch events arriving in one frame result in one render. The final position is still flushed immediately when the gesture ends.
- **Grid collision solver** — overlap resolution uses a spatial hash grid that moves with nodes, so each pass is near-linear instead of comparing every pair. Repulsion also keeps one node's force accumulation local instead of writing to it on every pair.
- **Optional layer transform** — with `viewportMode="transform"`, node views stay at their graph coordinates and pan/zoom is a single native transform on their container, so the node layer skips re-rendering entirely while you gesture. Edges are still re-projected each frame (they are two batched paths). The default `'project'` mode repositions every node in JavaScript each frame and keeps text re-rendered at its exact size; `'transform'` scales the whole layer, which is much cheaper for large graphs but may soften text at high zoom on some platforms.

## Roadmap

- [x] **Milestone 1** — Project foundation, package exports, peer dependencies, Expo example
- [x] **Milestone 2** — Graph data model, validation, update diffing and unit tests
- [x] **Milestone 3** — Force simulation (repulsion, springs, gravity, damping, cooling, collision)
- [x] **Milestone 4** — SVG rendering (`<NetworkGraph />`: dots, labels, edges, arrowheads, theme, animation)
- [x] **Milestone 5** — Interactions (pan, zoom, drag, tap)
- [x] **Milestone 6** — Developer experience (custom nodes, events, presets)
- [x] **Milestone 7** — Open-source release (docs, CI, npm)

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
  gestures/     → viewport maths, hit testing and touch handling
  types.ts      → public data types
  index.ts      → package entry point
example/        → Expo demo app (demoGraph.ts holds the 24-node demo data)
tests/          → unit and component tests (mocks for react-native / react-native-svg)
```

## Contributing

Issues and pull requests are welcome. Good first issues will be labelled once the core is in place.

## License

[MIT](./LICENSE)
