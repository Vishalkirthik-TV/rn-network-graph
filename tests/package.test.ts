import * as publicApi from '../src';
import type {
  ForceConfig,
  GraphEdge,
  GraphNode,
  SimulationNode,
} from '../src';

describe('package entry point', () => {
  it('loads the public module and exposes validateGraph', () => {
    expect(publicApi).toBeDefined();
    expect(typeof publicApi.validateGraph).toBe('function');
  });

  it('exposes the force simulation and its default config', () => {
    expect(typeof publicApi.ForceSimulation).toBe('function');

    const defaults: Readonly<ForceConfig> = publicApi.DEFAULT_FORCE_CONFIG;
    expect(defaults).toMatchObject({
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
    expect(Object.isFrozen(defaults)).toBe(true);
  });

  it('exposes the SVG renderer component and its default theme', () => {
    expect(typeof publicApi.NetworkGraph).toBe('function');

    const theme = publicApi.DEFAULT_NETWORK_GRAPH_THEME;
    expect(Object.isFrozen(theme)).toBe(true);
    expect(theme).toMatchObject({
      background: '#0F141C',
      node: '#7DD3FC',
      edge: '#7C8DA6',
      edgeOpacity: 0.36,
      edgeWidth: 1.25,
      labelFontSize: 11,
    });
  });

  it('exposes the interaction defaults alongside the component', () => {
    expect(publicApi.DEFAULT_MIN_ZOOM).toBe(0.5);
    expect(publicApi.DEFAULT_MAX_ZOOM).toBe(2.5);

    const viewport: publicApi.GraphViewport = { x: 12, y: -8, scale: 1.5 };
    expect(viewport.scale).toBe(1.5);
  });

  it('accepts the documented node and edge shapes', () => {
    const nodes: GraphNode[] = [
      { id: 'a', label: 'Node A', x: 100, y: 80, radius: 24, color: '#5eead4' },
      { id: 'b', label: 'Node B', data: { kind: 'custom' } },
    ];

    const edges: GraphEdge[] = [
      { id: 'a-b', source: 'a', target: 'b', directed: true },
    ];

    const result = publicApi.validateGraph(nodes, edges);

    expect(result.valid).toBe(true);
    expect(edges[0]?.source).toBe('a');
  });

  it('runs the force layout through the public entry point', () => {
    const nodes: GraphNode[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ];

    const simulation = new publicApi.ForceSimulation({
      nodes,
      edges,
      width: 360,
      height: 480,
    });
    const node: SimulationNode | undefined = simulation.getNode('a');

    expect(node).toBeDefined();
    expect(simulation.alpha).toBe(1);
    expect(simulation.tick(1000)).toBe(false);
    expect(simulation.active).toBe(false);
    expect(simulation.nodes).toHaveLength(3);
    expect(
      simulation.nodes.every(
        (item) => Number.isFinite(item.x) && Number.isFinite(item.y),
      ),
    ).toBe(true);
  });
});
