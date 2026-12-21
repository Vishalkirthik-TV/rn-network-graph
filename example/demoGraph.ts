import type { GraphEdge, GraphNode } from 'rn-network-graph';

/**
 * Demo graph for the Milestone 4 preview: 24 nodes in five colour-coded
 * clusters connected by 33 edges. Nodes are small dots (4–7 px radius) so the
 * layout reads like a dense Obsidian-style graph rather than a grid of cards.
 * The four edges leaving Core are directed and labelled to exercise arrowheads
 * and edge label pills.
 */

export const DEMO_COLORS = {
  core: '#22D3EE',
  forces: '#FBBF24',
  render: '#A78BFA',
  input: '#FB7185',
  data: '#34D399',
} as const;

export const DEMO_NODES: GraphNode[] = [
  { id: 'core', label: 'Core', radius: 7, color: DEMO_COLORS.core },

  { id: 'forces', label: 'Forces', radius: 6, color: DEMO_COLORS.forces },
  { id: 'springs', label: 'Springs', radius: 4.5, color: DEMO_COLORS.forces },
  { id: 'repulsion', label: 'Repulsion', radius: 4.5, color: DEMO_COLORS.forces },
  { id: 'gravity', label: 'Gravity', radius: 4, color: DEMO_COLORS.forces },
  { id: 'damping', label: 'Damping', radius: 4, color: DEMO_COLORS.forces },
  { id: 'collision', label: 'Collision', radius: 4, color: DEMO_COLORS.forces },

  { id: 'render', label: 'Render', radius: 6, color: DEMO_COLORS.render },
  { id: 'svg', label: 'SVG', radius: 4.5, color: DEMO_COLORS.render },
  { id: 'dots', label: 'Dots', radius: 4.5, color: DEMO_COLORS.render },
  { id: 'labels', label: 'Labels', radius: 4, color: DEMO_COLORS.render },
  { id: 'arrows', label: 'Arrows', radius: 4, color: DEMO_COLORS.render },
  { id: 'theme', label: 'Theme', radius: 4, color: DEMO_COLORS.render },

  { id: 'input', label: 'Input', radius: 6, color: DEMO_COLORS.input },
  { id: 'pan', label: 'Pan', radius: 4, color: DEMO_COLORS.input },
  { id: 'zoom', label: 'Zoom', radius: 4, color: DEMO_COLORS.input },
  { id: 'drag', label: 'Drag', radius: 4, color: DEMO_COLORS.input },
  { id: 'pinch', label: 'Pinch', radius: 4, color: DEMO_COLORS.input },

  { id: 'data', label: 'Data', radius: 6, color: DEMO_COLORS.data },
  { id: 'nodes', label: 'Nodes', radius: 4.5, color: DEMO_COLORS.data },
  { id: 'edges', label: 'Edges', radius: 4.5, color: DEMO_COLORS.data },
  { id: 'checks', label: 'Checks', radius: 4, color: DEMO_COLORS.data },
  { id: 'diff', label: 'Diff', radius: 4, color: DEMO_COLORS.data },
  { id: 'types', label: 'Types', radius: 4, color: DEMO_COLORS.data },
];

const EDGE_PAIRS: ReadonlyArray<readonly [source: string, target: string]> = [
  // Core hubs.
  ['core', 'forces'],
  ['core', 'render'],
  ['core', 'input'],
  ['core', 'data'],

  // Forces cluster.
  ['forces', 'springs'],
  ['forces', 'repulsion'],
  ['springs', 'damping'],
  ['repulsion', 'gravity'],
  ['damping', 'collision'],
  ['gravity', 'collision'],

  // Renderer cluster.
  ['render', 'svg'],
  ['render', 'dots'],
  ['render', 'labels'],
  ['svg', 'arrows'],
  ['dots', 'labels'],
  ['labels', 'theme'],
  ['labels', 'arrows'],

  // Input cluster.
  ['input', 'pan'],
  ['input', 'zoom'],
  ['input', 'drag'],
  ['pan', 'drag'],
  ['zoom', 'pinch'],
  ['input', 'pinch'],

  // Data cluster.
  ['data', 'nodes'],
  ['data', 'edges'],
  ['nodes', 'edges'],
  ['edges', 'checks'],
  ['nodes', 'checks'],
  ['checks', 'diff'],
  ['diff', 'types'],

  // Bridges between clusters.
  ['labels', 'nodes'],
  ['edges', 'svg'],
  ['collision', 'dots'],
];

const HUB_EDGE_META: Readonly<
  Record<string, { readonly directed: true; readonly label: string }>
> = {
  'core->forces': { directed: true, label: 'simulates' },
  'core->render': { directed: true, label: 'draws' },
  'core->input': { directed: true, label: 'listens' },
  'core->data': { directed: true, label: 'checks' },
};

export const DEMO_EDGES: GraphEdge[] = EDGE_PAIRS.map(
  ([source, target], index) => ({
    id: `demo-e${index}`,
    source,
    target,
    ...(HUB_EDGE_META[`${source}->${target}`] ?? {}),
  }),
);
