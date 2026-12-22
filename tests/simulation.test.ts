import {
  DEFAULT_FORCE_CONFIG,
  FORCE_PRESETS,
  ForceSimulation,
  validateGraph,
} from '../src';
import type { GraphEdge, GraphNode, SimulationNode } from '../src';

function settle(simulation: ForceSimulation): number {
  let ticks = 0;
  while (ticks < 10_000) {
    ticks += 1;
    if (!simulation.tick()) {
      break;
    }
  }
  return ticks;
}

function distance(a: SimulationNode, b: SimulationNode): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function centroid(nodes: readonly SimulationNode[]): { x: number; y: number } {
  const x = nodes.reduce((sum, node) => sum + node.x, 0) / nodes.length;
  const y = nodes.reduce((sum, node) => sum + node.y, 0) / nodes.length;
  return { x, y };
}

function meanEdgeLength(simulation: ForceSimulation): number {
  const total = simulation.edges.reduce(
    (sum, edge) => sum + distance(edge.source, edge.target),
    0,
  );
  return total / Math.max(1, simulation.edges.length);
}

function expectNoOverlaps(
  simulation: ForceSimulation,
  tolerance = 1e-6,
): void {
  const { nodes, config } = simulation;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      const minimum = a.radius + b.radius + config.collisionPadding;
      expect(distance(a, b)).toBeGreaterThanOrEqual(minimum - tolerance);
    }
  }
}

function makeHundredNodeGraph(): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = Array.from({ length: 100 }, (_, index) => ({
    id: `n${index}`,
  }));
  const seen = new Set<string>();
  const edges: GraphEdge[] = [];

  const addEdge = (source: number, target: number): void => {
    if (source === target) {
      return;
    }
    const key = source < target ? `${source}-${target}` : `${target}-${source}`;
    if (seen.has(key) || edges.length >= 200) {
      return;
    }
    seen.add(key);
    edges.push({
      id: `e${edges.length}`,
      source: `n${source}`,
      target: `n${target}`,
    });
  };

  for (let index = 0; index < 100; index += 1) {
    addEdge(index, (index + 1) % 100);
    addEdge(index, (index + 7) % 100);
  }

  // Deterministic fill to exactly 200 edges.
  let state = 42;
  while (edges.length < 200) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const source = state % 100;
    state = (state * 1664525 + 1013904223) >>> 0;
    const target = state % 100;
    addEdge(source, target);
  }

  return { nodes, edges };
}

const previewNodes: GraphNode[] = [
  { id: 'layout', label: 'Layout' },
  { id: 'renderer', label: 'Render' },
  { id: 'interaction', label: 'Input' },
  { id: 'engine', label: 'Core' },
  { id: 'physics', label: 'Physics' },
];

const previewEdges: GraphEdge[] = [
  ['layout', 'renderer'],
  ['layout', 'interaction'],
  ['layout', 'engine'],
  ['renderer', 'engine'],
  ['renderer', 'physics'],
  ['interaction', 'engine'],
  ['interaction', 'physics'],
  ['engine', 'physics'],
].map(([source, target], index) => ({
  id: `e${index}`,
  source: source!,
  target: target!,
}));

describe('ForceSimulation basics', () => {
  it('exposes the public class and default config from the package entry', () => {
    expect(typeof ForceSimulation).toBe('function');
    expect(DEFAULT_FORCE_CONFIG).toMatchObject({
      repulsion: 300,
      linkDistance: 100,
      linkStrength: 0.08,
      damping: 0.85,
      nodeRadius: 6,
      collisionPadding: 8,
      alphaDecay: 0.0228,
      alphaMin: 0.001,
      seed: 1,
    });
  });

  it('builds runtime nodes and edges and starts at full heat', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });

    expect(simulation.nodes.map((node) => node.id)).toEqual(
      previewNodes.map((node) => node.id),
    );
    expect(simulation.edges.map((edge) => edge.id)).toEqual(
      previewEdges.map((edge) => edge.id),
    );
    expect(simulation.nodes[0]!.graphNode).toBe(previewNodes[0]);
    expect(simulation.edges[0]!.source).toBe(simulation.getNode('layout'));
    expect(simulation.edges[0]!.target).toBe(simulation.getNode('renderer'));
    expect(simulation.getNode('missing')).toBeUndefined();
    expect(simulation.width).toBe(350);
    expect(simulation.height).toBe(470);
    expect(simulation.alpha).toBe(1);
    expect(simulation.active).toBe(true);
    expect(simulation.graph.issues).toEqual([]);
    expect(simulation.config).toEqual(DEFAULT_FORCE_CONFIG);
    expect(Object.isFrozen(simulation.config)).toBe(true);
  });

  it('never mutates its input arrays or items', () => {
    const nodes = Object.freeze(previewNodes.map((node) => Object.freeze({ ...node })));
    const edges = Object.freeze(previewEdges.map((edge) => Object.freeze({ ...edge })));
    const nodesSnapshot = JSON.stringify(nodes);
    const edgesSnapshot = JSON.stringify(edges);

    const simulation = new ForceSimulation({
      nodes,
      edges,
      width: 350,
      height: 470,
    });
    settle(simulation);

    expect(JSON.stringify(nodes)).toBe(nodesSnapshot);
    expect(JSON.stringify(edges)).toBe(edgesSnapshot);
  });

  it('is empty and settled for an empty graph until nodes arrive', () => {
    const simulation = new ForceSimulation({
      nodes: [],
      edges: [],
      width: 350,
      height: 470,
    });

    expect(simulation.nodes).toEqual([]);
    expect(simulation.edges).toEqual([]);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
    expect(simulation.tick()).toBe(false);
    expect(simulation.tick(100)).toBe(false);
    simulation.reheat();
    expect(simulation.active).toBe(false);

    const changes = simulation.setGraph([{ id: 'a' }], []);
    expect(changes.structureChanged).toBe(true);
    expect(simulation.alpha).toBe(1);
    expect(simulation.active).toBe(true);
    settle(simulation);
    expect(simulation.nodes).toHaveLength(1);
    expect(simulation.nodes[0]!.x).toBe(175);
    expect(simulation.nodes[0]!.y).toBe(235);
  });
});

describe('initial placement and configuration', () => {
  it('places a single node at the centre of the viewport', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'solo' }],
      edges: [],
      width: 350,
      height: 500,
    });

    expect(simulation.nodes[0]).toMatchObject({
      x: 175,
      y: 250,
      vx: 0,
      vy: 0,
      radius: 6,
    });

    settle(simulation);
    expect(simulation.nodes[0]).toMatchObject({
      x: 175,
      y: 250,
      vx: 0,
      vy: 0,
    });
  });

  it('falls back to 320x320 for invalid viewport dimensions', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'solo' }],
      edges: [],
      width: Number.NaN,
      height: -100,
    });

    expect(simulation.width).toBe(320);
    expect(simulation.height).toBe(320);
    expect(simulation.nodes[0]).toMatchObject({ x: 160, y: 160 });
  });

  it('uses explicit coordinates as starting positions and fills in missing axes', () => {
    const simulation = new ForceSimulation({
      nodes: [
        { id: 'pinned', x: 40, y: 60 },
        { id: 'half', x: 300 },
        { id: 'auto' },
      ],
      edges: [],
      width: 400,
      height: 400,
    });

    expect(simulation.getNode('pinned')).toMatchObject({ x: 40, y: 60 });
    const half = simulation.getNode('half')!;
    expect(half.x).toBe(300);
    expect(Number.isFinite(half.y)).toBe(true);
    expect(half.y).not.toBe(60);
    const auto = simulation.getNode('auto')!;
    expect(auto.x).not.toBe(300);
    expect(auto.x).toBeGreaterThan(0);
    expect(auto.x).toBeLessThan(400);
    expect(auto.y).toBeGreaterThan(0);
    expect(auto.y).toBeLessThan(400);
  });

  it('uses node radii and falls back for unusable radii', () => {
    const simulation = new ForceSimulation({
      nodes: [
        { id: 'custom', radius: 30 },
        { id: 'zero', radius: 0 },
        { id: 'negative', radius: -5 },
        { id: 'nan', radius: Number.NaN },
        { id: 'inf', radius: Number.POSITIVE_INFINITY },
        { id: 'default' },
      ],
      edges: [],
      width: 350,
      height: 500,
      config: { nodeRadius: 20 },
    });

    expect(simulation.nodes.map((node) => node.radius)).toEqual([
      30, 0, 20, 20, 20, 20,
    ]);
  });

  it('spreads nodes over the viewport deterministically for the same seed', () => {
    const make = (seed?: number) =>
      new ForceSimulation({
        nodes: previewNodes,
        edges: [],
        width: 350,
        height: 470,
        ...(seed === undefined ? {} : { config: { seed } }),
      });

    const first = make();
    const second = make();
    expect(first.nodes.map((node) => [node.x, node.y])).toEqual(
      second.nodes.map((node) => [node.x, node.y]),
    );

    for (const node of first.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(350);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(470);
    }

    const differentSeed = make(2);
    expect(differentSeed.nodes.map((node) => [node.x, node.y])).not.toEqual(
      first.nodes.map((node) => [node.x, node.y]),
    );
  });

  it('is deterministic with a custom seed', () => {
    const first = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
      config: { seed: 9 },
    });
    const second = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
      config: { seed: 9 },
    });
    settle(first);
    settle(second);

    expect(first.nodes.map((node) => [node.x, node.y])).toEqual(
      second.nodes.map((node) => [node.x, node.y]),
    );
    expect(
      first.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y)),
    ).toBe(true);
  });
});

describe('cooling, ticks and reheat', () => {
  it('cools by alphaDecay each tick and settles after 300 ticks by default', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [{ id: 'e', source: 'a', target: 'b' }],
      width: 350,
      height: 500,
    });

    expect(simulation.tick()).toBe(true);
    expect(simulation.alpha).toBeCloseTo(1 - 0.0228, 12);

    simulation.tick(99);
    expect(simulation.alpha).toBeCloseTo((1 - 0.0228) ** 100, 12);
    expect(simulation.active).toBe(true);

    expect(simulation.tick(1000)).toBe(false);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
  });

  it('counts exactly 300 ticks to settle with default values', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });

    expect(settle(simulation)).toBe(300);
    expect(simulation.alpha).toBe(0);
    expect(simulation.nodes.every((node) => node.vx === 0 && node.vy === 0)).toBe(
      true,
    );
  });

  it('does not move once settled', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);
    const snapshot = simulation.nodes.map((node) => [node.x, node.y]);

    expect(simulation.tick()).toBe(false);
    expect(simulation.tick(50)).toBe(false);
    expect(simulation.nodes.map((node) => [node.x, node.y])).toEqual(snapshot);
  });

  it('ignores non-positive or non-finite tick counts', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    const snapshot = simulation.nodes.map((node) => [node.x, node.y]);

    for (const count of [0, -1, -10.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(simulation.tick(count)).toBe(true);
    }
    expect(simulation.alpha).toBe(1);
    expect(simulation.nodes.map((node) => [node.x, node.y])).toEqual(snapshot);

    simulation.tick(2.9);
    expect(simulation.alpha).toBeCloseTo((1 - 0.0228) ** 2, 12);
  });

  it('reheats, clamps and settles through reheat()', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);
    const settled = simulation.nodes.map((node) => [node.x, node.y]);

    expect(simulation.reheat(0.4)).toBe(simulation);
    expect(simulation.alpha).toBe(0.4);
    expect(simulation.active).toBe(true);
    simulation.tick();
    expect(simulation.alpha).toBeCloseTo(0.4 * (1 - 0.0228), 12);
    expect(simulation.nodes.map((node) => [node.x, node.y])).not.toEqual(
      settled,
    );

    simulation.reheat(5);
    expect(simulation.alpha).toBe(1);
    simulation.reheat(-2);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
    expect(simulation.nodes.every((node) => node.vx === 0 && node.vy === 0)).toBe(
      true,
    );

    simulation.reheat(Number.NaN);
    expect(simulation.alpha).toBe(1);
  });
});

describe('force-directed layout quality', () => {
  it('produces a finite, centred, overlap-free layout for the 5-node preview', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);

    expect(simulation.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true);
    expectNoOverlaps(simulation);
    const center = centroid(simulation.nodes);
    expect(center.x).toBeCloseTo(175, 1);
    expect(center.y).toBeCloseTo(235, 1);

    for (const edge of simulation.edges) {
      const length = distance(edge.source, edge.target);
      expect(length).toBeGreaterThan(50);
      expect(length).toBeLessThan(200);
    }
    expect(meanEdgeLength(simulation)).toBeGreaterThan(90);
    expect(meanEdgeLength(simulation)).toBeLessThan(160);
  });

  it('is deterministic: same input, viewport, config and seed give the same layout', () => {
    const build = () =>
      new ForceSimulation({
        nodes: previewNodes.map((node) => ({ ...node })),
        edges: previewEdges.map((edge) => ({ ...edge })),
        width: 350,
        height: 470,
      });

    const first = build();
    const second = build();
    settle(first);
    settle(second);

    expect(first.nodes.map((node) => [node.x, node.y])).toEqual(
      second.nodes.map((node) => [node.x, node.y]),
    );
  });

  it('keeps edges springy and responds to linkDistance, repulsion and gravity', () => {
    const build = (config: Partial<typeof DEFAULT_FORCE_CONFIG>) => {
      const simulation = new ForceSimulation({
        nodes: previewNodes,
        edges: previewEdges,
        width: 350,
        height: 470,
        config,
      });
      settle(simulation);
      return simulation;
    };

    const tight = build({ linkDistance: 70 });
    const loose = build({ linkDistance: 140 });
    expect(meanEdgeLength(loose)).toBeGreaterThan(meanEdgeLength(tight) + 20);

    // Larger repulsion relative to gravity spreads the same graph wider.
    const compact = build({ repulsion: 80, gravity: 0.01 });
    const spread = build({ repulsion: 600, gravity: 0.01 });
    const widthOf = (simulation: ForceSimulation) => {
      const xs = simulation.nodes.map((node) => node.x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(widthOf(spread)).toBeGreaterThan(widthOf(compact));

    // More gravity keeps the same graph more compact.
    const gentle = build({ gravity: 0.002 });
    const strong = build({ gravity: 0.02 });
    expect(widthOf(strong)).toBeLessThan(widthOf(gentle));
  });

  it('settles a two-node spring at its rest length and keeps repulsion from collapsing it', () => {
    const spring = new ForceSimulation({
      nodes: [
        { id: 'a', x: 100, y: 250 },
        { id: 'b', x: 220, y: 250 },
      ],
      edges: [{ id: 'e', source: 'a', target: 'b' }],
      width: 350,
      height: 500,
      config: {
        repulsion: 0,
        gravity: 0,
        linkDistance: 120,
        linkStrength: 0.5,
        alphaDecay: 0.01,
        alphaMin: 0.0001,
      },
    });
    settle(spring);
    expect(distance(spring.nodes[0]!, spring.nodes[1]!)).toBeCloseTo(120, 0);

    const repelled = new ForceSimulation({
      nodes: [
        { id: 'a', x: 100, y: 250 },
        { id: 'b', x: 220, y: 250 },
      ],
      edges: [],
      width: 350,
      height: 500,
      config: { gravity: 0, damping: 0.5 },
    });
    settle(repelled);
    expect(distance(repelled.nodes[0]!, repelled.nodes[1]!)).toBeGreaterThan(240);
  });

  it('settles 100 nodes / 200 edges without overlaps or runaway positions', () => {
    const { nodes, edges } = makeHundredNodeGraph();
    const simulation = new ForceSimulation({
      nodes,
      edges,
      width: 390,
      height: 700,
    });

    expect(simulation.nodes).toHaveLength(100);
    expect(simulation.edges).toHaveLength(200);

    const ticks = settle(simulation);
    expect(ticks).toBe(300);
    expect(simulation.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true);
    expectNoOverlaps(simulation, 0.05);

    const center = centroid(simulation.nodes);
    expect(center.x).toBeCloseTo(195, 0);
    expect(center.y).toBeCloseTo(350, 0);

    const xs = simulation.nodes.map((node) => node.x);
    const ys = simulation.nodes.map((node) => node.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(500);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(550);

    expect(meanEdgeLength(simulation)).toBeGreaterThan(70);
    expect(meanEdgeLength(simulation)).toBeLessThan(150);

    const again = new ForceSimulation({
      nodes,
      edges,
      width: 390,
      height: 700,
    });
    settle(again);
    expect(again.nodes.map((node) => [node.x, node.y])).toEqual(
      simulation.nodes.map((node) => [node.x, node.y]),
    );
  });

  it('handles isolated nodes and a single node without collapsing into overlap', () => {
    const nodes: GraphNode[] = Array.from({ length: 10 }, (_, index) => ({
      id: `n${index}`,
    }));
    const simulation = new ForceSimulation({
      nodes,
      edges: [],
      width: 350,
      height: 500,
    });
    settle(simulation);

    expectNoOverlaps(simulation);
    expect(simulation.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true);
    const center = centroid(simulation.nodes);
    expect(center.x).toBeCloseTo(175, 0);
    expect(center.y).toBeCloseTo(250, 0);
  });

  it('skips invalid input like validateGraph and reports the issues', () => {
    const messyNodes = [
      { id: 'a' },
      { id: 'b' },
      { id: 'a', label: 'duplicate' },
      { id: '' },
      null,
    ] as unknown as GraphNode[];
    const messyEdges = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'a', target: 'missing' },
      { id: 'e3', source: 'a', target: 'a' },
      { id: 'e4', source: 'ghost', target: 'b' },
    ] as GraphEdge[];

    const simulation = new ForceSimulation({
      nodes: messyNodes,
      edges: messyEdges,
      width: 350,
      height: 500,
    });

    const validation = validateGraph(messyNodes, messyEdges);
    expect(simulation.graph.issues).toEqual(validation.issues);
    expect(simulation.nodes.map((node) => node.id)).toEqual(['a', 'b']);
    expect(simulation.edges.map((edge) => edge.id)).toEqual(['e1']);
    expect(simulation.graph.nodes).toEqual([messyNodes[0], messyNodes[1]]);
    expect(simulation.graph.nodes[0]).toBe(messyNodes[0]);

    settle(simulation);
    expectNoOverlaps(simulation);
    expect(simulation.nodes.every((node) => Number.isFinite(node.x) && Number.isFinite(node.y))).toBe(true);
  });
});

describe('updating graph data with setGraph', () => {
  it('treats re-created and reordered input as unchanged and keeps runtime nodes', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);

    const before = new Map(
      simulation.nodes.map((node) => [node.id, node] as const),
    );
    const beforePositions = new Map(
      simulation.nodes.map((node) => [node.id, [node.x, node.y]] as const),
    );

    const nextNodes = [...previewNodes].reverse().map((node) => ({ ...node }));
    const nextEdges = [...previewEdges].reverse().map((edge) => ({ ...edge }));
    const changes = simulation.setGraph(nextNodes, nextEdges);

    expect(changes).toEqual({
      changed: false,
      structureChanged: false,
      addedNodeIds: [],
      removedNodeIds: [],
      updatedNodeIds: [],
      addedEdgeIds: [],
      removedEdgeIds: [],
      updatedEdgeIds: [],
    });
    expect(simulation.nodes.map((node) => node.id)).toEqual(
      nextNodes.map((node) => node.id),
    );
    for (const node of simulation.nodes) {
      expect(node).toBe(before.get(node.id));
      expect(node.graphNode).toBe(nextNodes.find((item) => item.id === node.id));
      expect([node.x, node.y]).toEqual(beforePositions.get(node.id));
    }
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
    expect(simulation.edges[0]!.edge).toBe(nextEdges[0]);
  });

  it('updates labels, colours and data without reheating or moving nodes', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);
    const runtimeNode = simulation.nodes[0]!;
    const position = [runtimeNode.x, runtimeNode.y];
    const edgesBefore = simulation.edges.map((edge) => edge.edge);

    const nextNodes = previewNodes.map((node, index) =>
      index === 0
        ? { ...node, label: 'New name', color: '#FF0000', data: { fresh: true } }
        : { ...node },
    );
    const nextEdges = previewEdges.map((edge, index) =>
      index === 0
        ? { ...edge, label: 'Connects', color: '#00FF00', directed: true }
        : { ...edge },
    );

    const changes = simulation.setGraph(nextNodes, nextEdges);

    expect(changes).toMatchObject({
      changed: true,
      structureChanged: false,
      updatedNodeIds: ['layout'],
      updatedEdgeIds: ['e0'],
    });
    expect(simulation.nodes[0]).toBe(runtimeNode);
    expect(runtimeNode.graphNode).toBe(nextNodes[0]);
    expect(runtimeNode.graphNode.label).toBe('New name');
    expect([runtimeNode.x, runtimeNode.y]).toEqual(position);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
    expect(edgesBefore[0]).not.toBe(simulation.edges[0]!.edge);
    expect(simulation.edges[0]!.edge).toBe(nextEdges[0]);

    // A tick does nothing because the simulation stayed settled.
    simulation.tick();
    expect([runtimeNode.x, runtimeNode.y]).toEqual(position);
  });

  it('refreshes radius on a non-structural node update without reheating', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a', radius: 10 }, { id: 'b' }],
      edges: [],
      width: 350,
      height: 470,
    });
    settle(simulation);
    const node = simulation.getNode('a')!;
    const position = [node.x, node.y];

    const changes = simulation.setGraph(
      [{ id: 'a', radius: 25 }, { id: 'b' }],
      [],
    );

    expect(changes).toMatchObject({
      changed: true,
      structureChanged: false,
      updatedNodeIds: ['a'],
    });
    expect(node.radius).toBe(25);
    expect([node.x, node.y]).toEqual(position);
    expect(simulation.alpha).toBe(0);
  });

  it('keeps existing nodes in place and lays out newly added nodes after a reheat', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);

    const before = new Map(
      simulation.nodes.map((node) => [node.id, { node, x: node.x, y: node.y }] as const),
    );

    const nextNodes = [...previewNodes, { id: 'extra', label: 'Extra' }];
    const nextEdges = [
      ...previewEdges,
      { id: 'e-extra', source: 'extra', target: 'engine' },
    ];
    const changes = simulation.setGraph(nextNodes, nextEdges);

    expect(changes).toMatchObject({
      changed: true,
      structureChanged: true,
      addedNodeIds: ['extra'],
      addedEdgeIds: ['e-extra'],
    });
    expect(simulation.alpha).toBe(1);
    expect(simulation.active).toBe(true);
    expect(simulation.nodes).toHaveLength(6);
    for (const node of simulation.nodes) {
      const previous = before.get(node.id);
      if (previous !== undefined) {
        expect(node).toBe(previous.node);
        expect([node.x, node.y]).toEqual([previous.x, previous.y]);
      }
    }
    const added = simulation.getNode('extra')!;
    expect(added.vx).toBe(0);
    expect(added.vy).toBe(0);
    expect(Number.isFinite(added.x)).toBe(true);
    expect(Number.isFinite(added.y)).toBe(true);
    expect(simulation.edges[simulation.edges.length - 1]).toMatchObject({
      id: 'e-extra',
      source: added,
      target: simulation.getNode('engine'),
    });
    expect(simulation.edges[simulation.edges.length - 1]!.edge).toBe(
      nextEdges[nextEdges.length - 1],
    );

    settle(simulation);
    expectNoOverlaps(simulation);
    expect(centroid(simulation.nodes).x).toBeCloseTo(175, 0);
    expect(centroid(simulation.nodes).y).toBeCloseTo(235, 0);
  });

  it('uses explicit coordinates for an added node', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a', x: 100, y: 100 }],
      edges: [],
      width: 350,
      height: 470,
    });
    settle(simulation);

    simulation.setGraph(
      [
        { id: 'a', x: 100, y: 100 },
        { id: 'b', x: 250, y: 300 },
      ],
      [],
    );

    expect(simulation.getNode('b')).toMatchObject({ x: 250, y: 300 });
    // Changing the existing node's input x/y does not teleport it.
    const positionA = [simulation.getNode('a')!.x, simulation.getNode('a')!.y];
    simulation.setGraph(
      [
        { id: 'a', x: 999, y: 999 },
        { id: 'b', x: 250, y: 300 },
      ],
      [],
    );
    expect([simulation.getNode('a')!.x, simulation.getNode('a')!.y]).toEqual(
      positionA,
    );
  });

  it('drops removed nodes and edges, keeping the surviving nodes intact', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);
    const engine = simulation.getNode('engine')!;
    const beforePosition = [engine.x, engine.y];

    const nextNodes = previewNodes.filter(
      (node) => node.id !== 'physics' && node.id !== 'renderer',
    );
    const remainingIds = new Set(nextNodes.map((node) => node.id));
    const nextEdges = previewEdges.filter(
      (edge) => remainingIds.has(edge.source) && remainingIds.has(edge.target),
    );
    const changes = simulation.setGraph(nextNodes, nextEdges);

    expect(changes).toMatchObject({
      changed: true,
      structureChanged: true,
      removedNodeIds: ['renderer', 'physics'],
      removedEdgeIds: ['e0', 'e3', 'e4', 'e6', 'e7'],
    });
    expect(simulation.graph.issues).toEqual([]);
    expect(simulation.nodes.map((node) => node.id)).toEqual([
      'layout',
      'interaction',
      'engine',
    ]);
    expect(simulation.edges.map((edge) => edge.id)).toEqual(['e1', 'e2', 'e5']);
    expect(simulation.getNode('engine')).toBe(engine);
    expect([engine.x, engine.y]).toEqual(beforePosition);
    expect(simulation.getNode('physics')).toBeUndefined();
    expect(simulation.alpha).toBe(1);

    settle(simulation);
    expectNoOverlaps(simulation);
  });

  it('drops edges that reference removed or unknown nodes and reports them', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
      width: 350,
      height: 470,
    });
    settle(simulation);

    const changes = simulation.setGraph(
      [{ id: 'a' }],
      [{ id: 'e1', source: 'a', target: 'b' }],
    );

    expect(changes).toMatchObject({
      changed: true,
      structureChanged: true,
      removedNodeIds: ['b'],
      removedEdgeIds: ['e1'],
    });
    expect(simulation.nodes.map((node) => node.id)).toEqual(['a']);
    expect(simulation.edges).toEqual([]);
    expect(simulation.graph.issues).toHaveLength(1);
    expect(simulation.graph.issues[0]).toMatchObject({
      code: 'unknown-edge-endpoint',
      id: 'e1',
      endpoint: 'target',
      nodeId: 'b',
    });
  });

  it('reheats when an edge is added, removed or rewired', () => {
    const nodes: GraphNode[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const simulation = new ForceSimulation({
      nodes,
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
      width: 350,
      height: 470,
    });
    settle(simulation);

    const rewired = simulation.setGraph(nodes, [
      { id: 'e1', source: 'a', target: 'c' },
    ]);
    expect(rewired).toMatchObject({
      changed: true,
      structureChanged: true,
      updatedEdgeIds: ['e1'],
    });
    expect(simulation.alpha).toBe(1);
    expect(simulation.edges[0]!.target).toBe(simulation.getNode('c'));
    expect(simulation.edges[0]!.source).toBe(simulation.getNode('a'));
    settle(simulation);

    const removed = simulation.setGraph(nodes, []);
    expect(removed).toMatchObject({
      changed: true,
      structureChanged: true,
      removedEdgeIds: ['e1'],
    });
    expect(simulation.alpha).toBe(1);
    expect(simulation.edges).toEqual([]);
    settle(simulation);

    const added = simulation.setGraph(nodes, [
      { id: 'e2', source: 'b', target: 'c' },
    ]);
    expect(added).toMatchObject({
      changed: true,
      structureChanged: true,
      addedEdgeIds: ['e2'],
    });
    expect(simulation.alpha).toBe(1);
    expect(simulation.edges[0]!.edge).toEqual({
      id: 'e2',
      source: 'b',
      target: 'c',
    });
  });

  it('ignores invalid items in setGraph and leaves heat alone when nothing valid changed', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
      width: 350,
      height: 470,
    });
    settle(simulation);

    const changes = simulation.setGraph(
      [{ id: 'a' }, { id: 'b' }, { id: 'a' }],
      [
        { id: 'e1', source: 'a', target: 'b' },
        { id: 'e2', source: 'a', target: 'ghost' },
        { id: 'e3', source: 'b', target: 'b' },
      ],
    );

    expect(changes.changed).toBe(false);
    expect(changes.structureChanged).toBe(false);
    expect(simulation.nodes.map((node) => node.id)).toEqual(['a', 'b']);
    expect(simulation.edges.map((edge) => edge.id)).toEqual(['e1']);
    expect(simulation.alpha).toBe(0);
    expect(simulation.graph.issues.map((issue) => issue.code)).toEqual([
      'duplicate-node-id',
      'unknown-edge-endpoint',
      'self-loop',
    ]);
  });

  it('settles when the graph becomes empty and revives when repopulated', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);

    const cleared = simulation.setGraph([], []);
    expect(cleared).toMatchObject({
      changed: true,
      structureChanged: true,
      removedNodeIds: previewNodes.map((node) => node.id),
      removedEdgeIds: previewEdges.map((edge) => edge.id),
    });
    expect(simulation.nodes).toEqual([]);
    expect(simulation.edges).toEqual([]);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
    expect(simulation.tick()).toBe(false);

    const revived = simulation.setGraph(
      [{ id: 'a' }, { id: 'b' }],
      [{ id: 'e', source: 'a', target: 'b' }],
    );
    expect(revived).toMatchObject({
      changed: true,
      structureChanged: true,
      addedNodeIds: ['a', 'b'],
      addedEdgeIds: ['e'],
    });
    expect(simulation.alpha).toBe(1);
    expect(simulation.nodes).toHaveLength(2);
    expect(simulation.edges).toHaveLength(1);
    settle(simulation);
    expectNoOverlaps(simulation);
  });
});

describe('viewport and config updates', () => {
  it('setSize recentres gravity and reheats only when the size changes', () => {
    const simulation = new ForceSimulation({
      nodes: previewNodes,
      edges: previewEdges,
      width: 350,
      height: 470,
    });
    settle(simulation);
    const node = simulation.nodes[0]!;

    expect(simulation.setSize(350, 470)).toBe(simulation);
    expect(simulation.alpha).toBe(0);

    expect(simulation.setSize(Number.NaN, -5)).toBe(simulation);
    expect(simulation.width).toBe(350);
    expect(simulation.height).toBe(470);
    expect(simulation.alpha).toBe(0);

    simulation.setSize(500, 800);
    expect(simulation.width).toBe(500);
    expect(simulation.height).toBe(800);
    expect(simulation.alpha).toBe(1);
    expect(simulation.nodes[0]).toBe(node);

    settle(simulation);
    const center = centroid(simulation.nodes);
    expect(center.x).toBeCloseTo(250, 0);
    expect(center.y).toBeCloseTo(400, 0);
    expectNoOverlaps(simulation);
  });

  it('setConfig replaces the config over defaults, refreshes radii and only reheats on change', () => {
    const simulation = new ForceSimulation({
      nodes: [
        { id: 'a', radius: 30 },
        { id: 'b' },
        { id: 'c' },
        { id: 'd' },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'b' },
        { id: 'e2', source: 'b', target: 'c' },
        { id: 'e3', source: 'c', target: 'd' },
      ],
      width: 350,
      height: 470,
      config: { nodeRadius: 12, linkDistance: 90 },
    });
    settle(simulation);
    expect(simulation.getNode('a')!.radius).toBe(30);
    expect(simulation.getNode('b')!.radius).toBe(12);
    const meanBefore = meanEdgeLength(simulation);

    // Identical config (even as a fresh object) does not reheat.
    simulation.setConfig({ nodeRadius: 12, linkDistance: 90 });
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);

    // Overrides replace the previous config: unspecified values hit the defaults.
    simulation.setConfig({ linkDistance: 160 });
    expect(simulation.config).toEqual({
      ...DEFAULT_FORCE_CONFIG,
      linkDistance: 160,
    });
    expect(simulation.getNode('a')!.radius).toBe(30);
    expect(simulation.getNode('b')!.radius).toBe(DEFAULT_FORCE_CONFIG.nodeRadius);
    expect(simulation.alpha).toBe(1);

    settle(simulation);
    expect(meanEdgeLength(simulation)).toBeGreaterThan(meanBefore);
    expectNoOverlaps(simulation);

    simulation.setConfig();
    expect(simulation.config).toEqual(DEFAULT_FORCE_CONFIG);
    expect(simulation.alpha).toBe(1);
    settle(simulation);
    expect(meanEdgeLength(simulation)).toBeGreaterThan(80);
    expect(meanEdgeLength(simulation)).toBeLessThan(160);
    expectNoOverlaps(simulation);

    // Invalid overrides are guarded and equal-to-default calls do not reheat.
    simulation.setConfig(null);
    expect(simulation.alpha).toBe(0);
    simulation.setConfig({ repulsion: -1, damping: 5, linkDistance: Number.NaN });
    expect(simulation.config).toEqual({
      ...DEFAULT_FORCE_CONFIG,
      repulsion: 0,
      damping: 1,
    });
    expect(simulation.alpha).toBe(1);
  });

  it('setConfig on an empty graph keeps it settled', () => {
    const simulation = new ForceSimulation({
      nodes: [],
      edges: [],
      width: 350,
      height: 470,
    });

    simulation.setConfig({ repulsion: 1000 });
    expect(simulation.config.repulsion).toBe(1000);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);
  });

  it('applies a force preset from the constructor and setConfig', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
      width: 350,
      height: 470,
      preset: 'spread',
    });
    expect(simulation.config).toEqual(FORCE_PRESETS.spread);

    // Overrides win over the preset.
    simulation.setConfig({ seed: 3 }, 'compact');
    expect(simulation.config).toEqual({ ...FORCE_PRESETS.compact, seed: 3 });
    expect(simulation.alpha).toBe(1);

    // Unknown preset names fall back to the default preset.
    simulation.setConfig(
      { linkDistance: 120 },
      'nope' as unknown as 'compact',
    );
    expect(simulation.config).toEqual({
      ...DEFAULT_FORCE_CONFIG,
      linkDistance: 120,
    });
  });
});

describe('pinning nodes', () => {
  it('pins, moves and releases nodes without changing heat', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [],
      width: 300,
      height: 300,
    });
    const a = simulation.getNode('a')!;
    expect(a.fixed).toBe(false);
    expect(simulation.isPinned('a')).toBe(false);

    a.vx = 5;
    a.vy = -2;
    a.forceX = 3;
    a.forceY = 4;
    expect(simulation.pinNode('a', 70, 80)).toBe(true);
    expect(a.fixed).toBe(true);
    expect(simulation.isPinned('a')).toBe(true);
    expect([a.x, a.y]).toEqual([70, 80]);
    expect([a.vx, a.vy, a.forceX, a.forceY]).toEqual([0, 0, 0, 0]);

    // Optional coordinates: finite values move the node, other values keep
    // the current coordinate.
    expect(simulation.pinNode('a', Number.NaN, 90)).toBe(true);
    expect([a.x, a.y]).toEqual([70, 90]);
    expect(simulation.pinNode('a', 110)).toBe(true);
    expect(a.x).toBe(110);
    expect(a.y).toBe(90);

    expect(simulation.pinNode('ghost', 1, 2)).toBe(false);
    expect(simulation.isPinned('ghost')).toBe(false);
    expect(simulation.unpinNode('ghost')).toBe(false);

    settle(simulation);
    simulation.pinNode('b', 120, 130);
    expect(simulation.alpha).toBe(0);
    expect(simulation.active).toBe(false);

    expect(simulation.unpinNode('a')).toBe(true);
    expect(a.fixed).toBe(false);
    expect(simulation.isPinned('a')).toBe(false);
    expect(simulation.getNode('b')!.fixed).toBe(true);
  });

  it('holds pinned nodes still through forces and collisions while neighbours settle', () => {
    const simulation = new ForceSimulation({
      nodes: [
        { id: 'a', x: 30, y: 60 },
        { id: 'b', x: 80, y: 60 },
        { id: 'c', x: 130, y: 60 },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'b' },
        { id: 'e2', source: 'b', target: 'c' },
      ],
      width: 300,
      height: 300,
    });
    const a = simulation.getNode('a')!;
    const b = simulation.getNode('b')!;
    const c = simulation.getNode('c')!;
    expect(simulation.pinNode('a', 20, 30)).toBe(true);

    // Put b right on top of the pinned node so collision resolution has to
    // push it away without moving a.
    b.x = 20;
    b.y = 30;
    settle(simulation);

    expect([a.x, a.y]).toEqual([20, 30]);
    expect(b.x !== 20 || b.y !== 30).toBe(true);
    expect(c.x !== 130 || c.y !== 60).toBe(true);
    expect(
      Math.hypot(b.x - a.x, b.y - a.y),
    ).toBeGreaterThanOrEqual(
      a.radius + b.radius + simulation.config.collisionPadding - 1e-6,
    );
    expectNoOverlaps(simulation);
  });

  it('resumes motion after unpinNode and reheat', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a', x: 200, y: 200 }],
      edges: [],
      width: 300,
      height: 300,
    });
    const a = simulation.getNode('a')!;
    simulation.pinNode('a', 30, 40);
    settle(simulation);
    expect([a.x, a.y]).toEqual([30, 40]);

    simulation.unpinNode('a');
    expect(simulation.active).toBe(false);
    simulation.reheat();
    expect(simulation.active).toBe(true);
    settle(simulation);

    // Gravity pulls the freed node toward the viewport centre.
    expect(a.x).toBeGreaterThan(30);
    expect(a.y).toBeGreaterThan(40);
    expect(Math.hypot(a.x - 150, a.y - 150)).toBeLessThan(
      Math.hypot(30 - 150, 40 - 150),
    );
  });

  it('keeps pins for surviving nodes across setGraph and never pins new ones', () => {
    const simulation = new ForceSimulation({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
      width: 300,
      height: 300,
    });
    const a = simulation.getNode('a')!;
    simulation.pinNode('a', 25, 35);

    simulation.setGraph(
      [
        { id: 'a', label: 'A' },
        { id: 'b' },
        { id: 'c' },
      ],
      [{ id: 'e2', source: 'a', target: 'c' }],
    );
    expect(simulation.getNode('a')).toBe(a);
    expect(simulation.isPinned('a')).toBe(true);
    expect([a.x, a.y]).toEqual([25, 35]);
    expect(simulation.isPinned('b')).toBe(false);
    expect(simulation.isPinned('c')).toBe(false);

    // Removing the node drops its pin; re-adding it creates a fresh free node.
    simulation.setGraph([{ id: 'b' }, { id: 'c' }], []);
    expect(simulation.isPinned('a')).toBe(false);
    simulation.setGraph(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      [],
    );
    expect(simulation.isPinned('a')).toBe(false);
    expect(simulation.getNode('a')!.fixed).toBe(false);

    // Reconfiguring forces keeps pins intact.
    simulation.pinNode('b', 40, 50);
    simulation.setConfig({ nodeRadius: 9 });
    expect(simulation.isPinned('b')).toBe(true);
    expect([simulation.getNode('b')!.x, simulation.getNode('b')!.y]).toEqual([
      40, 50,
    ]);
    expect(simulation.getNode('b')!.radius).toBe(9);
  });
});
